<?php
/**
 * The site tools as Bench runs them: on a throwaway site made from a real
 * blockstudio-theme checkout (BENCH_THEME, the folder to copy), in the order
 * a site is made. Each assertion names the step, so a failure says where the
 * workflow broke.
 *
 * Without BENCH_THEME the tests are skipped: CI checks out the theme and
 * sets it.
 *
 * @package blockstudio-bench
 */

namespace Bench\Tests;

use PHPUnit\Framework\TestCase;

final class LifecycleTest extends TestCase {

	/** @var list<string> */
	private array $copies = [];

	private static function source(): string {
		return rtrim( (string) getenv( 'BENCH_THEME' ), '/' );
	}

	protected function setUp(): void {
		if ( '' === self::source() || ! is_file( self::source() . '/style.css' ) ) {
			$this->markTestSkipped( 'Set BENCH_THEME to a blockstudio-theme checkout.' );
		}
	}

	protected function tearDown(): void {
		foreach ( $this->copies as $copy ) {
			self::remove( $copy );
		}
	}

	/** A site folder with a copy of the theme's tracked working files in theme/. */
	private function copy(): string {
		$site = sys_get_temp_dir() . '/bench-lifecycle-' . bin2hex( random_bytes( 6 ) );
		self::mirror( self::source(), "$site/theme" );
		$this->copies[] = $site;
		return $site;
	}

	private static function mirror( string $from, string $to ): void {
		mkdir( $to, 0777, true );
		foreach ( scandir( $from ) ?: [] as $name ) {
			if ( in_array( $name, [ '.', '..', '.git', 'vendor', 'node_modules', 'test-results', '.phpunit.cache' ], true ) ) {
				continue;
			}
			if ( is_dir( "$from/$name" ) && ! is_link( "$from/$name" ) ) {
				self::mirror( "$from/$name", "$to/$name" );
			} elseif ( is_file( "$from/$name" ) ) {
				copy( "$from/$name", "$to/$name" );
			}
		}
	}

	private static function remove( string $dir ): void {
		foreach ( scandir( $dir ) ?: [] as $name ) {
			if ( '.' === $name || '..' === $name ) {
				continue;
			}
			is_dir( "$dir/$name" ) && ! is_link( "$dir/$name" ) ? self::remove( "$dir/$name" ) : unlink( "$dir/$name" );
		}
		rmdir( $dir );
	}

	/**
	 * Run a site tool (`design.php --apply`), or with `theme:` the theme's
	 * own (`theme:scripts/check.php`), on a site.
	 *
	 * @return array{int, string}
	 */
	private static function tool( string $site, string $command ): array {
		$command = str_starts_with( $command, 'theme:' )
			? 'php ' . substr( $command, 6 )
			: 'php ' . escapeshellarg( dirname( __DIR__ ) . '/' . strtok( $command, ' ' ) ) . " --site=$site" . substr( $command, strlen( (string) strtok( $command, ' ' ) ) );
		// DESIGN_OFFLINE: the design tool asks GitHub for the latest release
		// otherwise, and a test must not depend on the network.
		$cwd     = str_starts_with( $command, 'php scripts/' ) ? "$site/theme" : $site;
		$process = proc_open( $command, [ 1 => [ 'pipe', 'w' ], 2 => [ 'pipe', 'w' ] ], $pipes, $cwd, [ 'DESIGN_OFFLINE' => '1' ] + getenv() );
		self::assertIsResource( $process );
		$out  = stream_get_contents( $pipes[1] ) . stream_get_contents( $pipes[2] );
		$code = proc_close( $process );
		return [ $code, $out ];
	}

	/** The theme's version, as functions.php defines it. */
	private static function version(): string {
		return preg_match( "/_VERSION',\s*'([^']+)'/", (string) file_get_contents( self::source() . '/functions.php' ), $m ) ? $m[1] : '';
	}

	/**
	 * @return array<mixed>
	 */
	private static function json( string $file ): array {
		return (array) json_decode( (string) file_get_contents( $file ), true );
	}

	public function test_a_new_project_is_designed_edited_and_applied_again_without_losing_work(): void {
		$site = $this->copy();
		$dir  = "$site/theme";
		$des  = "$site/design";

		[ $code, $out ] = self::tool( $site, 'new-project.php --name="Sample Studio" --slug=sample-studio-theme --ns=sample' );
		$this->assertSame( 0, $code, "new-project: $out" );
		$this->assertDirectoryExists( "$dir/reference/blockstudio/hero", 'new-project: the reference blocks move out of the running theme' );
		$this->assertDirectoryDoesNotExist( "$dir/blockstudio/hero", 'new-project: no reference block stays active' );
		$this->assertSame( hash( 'sha256', (string) file_get_contents( "$dir/pages/home/index.php" ) ), self::json( "$des/design.json" )['scaffold']['home'] ?? '', 'new-project: design.json names the home page it left' );
		$this->assertSame( [ 'repo' => 'webmultipliers/blockstudio-theme', 'version' => self::version() ], self::json( "$des/design.json" )['origin'] ?? null, 'new-project: design.json names the release it started from' );

		$answers = [
			'site'      => [
				'name'    => 'Sample Studio',
				'business' => 'A made-up studio for this test.',
				'action'  => [ 'label' => 'Get in touch', 'url' => '/about/' ],
				'contact' => [ 'method' => 'email', 'value' => 'hello@sample.example' ],
			],
			'concept'   => [
				'idea'  => 'A sample card.',
				'moves' => [
					[ 'what' => 'A card for a header', 'where' => 'header', 'block' => 'card-top' ],
					[ 'what' => 'A card for an opening', 'where' => 'home#open', 'block' => 'card-opening' ],
					[ 'what' => 'A list of cards', 'where' => 'home#work', 'block' => 'card-list' ],
				],
			],
			// The design's values, in theme.json's shape: this proposal's own
			// colours, light only, and square corners.
			'tokens'    => [
				'settings' => [
					'color'  => [
						'palette' => array_map(
							static fn ( string $slug, string $color ): array => [ 'slug' => $slug, 'name' => $slug, 'color' => $color ],
							[ 'base', 'surface', 'contrast', 'muted', 'line', 'primary', 'on-primary', 'accent', 'on-accent' ],
							[ '#f4efe6', '#e9e2d4', '#1c1a17', '#55504a', '#cfc6b4', '#1f4d36', '#f4efe6', '#8a3b12', '#f4efe6' ]
						),
					],
					'custom' => [
						'dark'   => null,
						'scheme' => 'light',
						'radius' => [ 'sm' => '0', 'md' => '0', 'lg' => '0', 'full' => '0' ],
					],
				],
			],
			'header'    => [ 'block' => 'card-top', 'action' => true ],
			'footer'    => [ 'block' => 'card-foot' ],
			'reuse'     => [ 'faq' => 'Plain questions; the disclosure fits as it is.' ],
			'home'      => [
				'entries' => [
					[ 'id' => 'open', 'block' => 'card-opening', 'job' => 'Says what the studio makes.' ],
					[ 'id' => 'work', 'block' => 'card-list', 'job' => 'Shows the kinds of work.' ],
					[ 'id' => 'questions', 'block' => 'faq', 'job' => 'Answers what people ask first.' ],
				],
			],
			'pages'     => [
				[ 'slug' => 'about', 'title' => 'About', 'purpose' => 'Who runs the studio', 'plain' => 'A few paragraphs.' ],
			],
		];
		// A proposal whose colours fail contrast, or that names none, is refused whole.
		$before = (string) file_get_contents( "$dir/theme.json" );
		$weak   = $answers;
		$weak['tokens']['settings']['color']['palette'][3]['color'] = '#d8d0c0';
		file_put_contents( "$site/weak.json", (string) json_encode( $weak ) );
		[ $code, $out ] = self::tool( $site, 'design.php --answers=weak.json --apply' );
		$this->assertSame( 1, $code, "weak proposal: $out" );
		$this->assertStringContainsString( 'muted on base is', $out );
		file_put_contents( "$site/none.json", (string) json_encode( array_diff_key( $answers, [ 'tokens' => 1 ] ) ) );
		[ $code, $out ] = self::tool( $site, 'design.php --answers=none.json --apply' );
		$this->assertSame( 1, $code, "no tokens: $out" );
		$this->assertStringContainsString( 'has no `tokens`', $out );
		$this->assertSame( $before, (string) file_get_contents( "$dir/theme.json" ), 'a refused proposal writes nothing' );
		$this->assertSame( 'new', self::json( "$des/design.json" )['status'] );

		file_put_contents( "$site/answers.json", (string) json_encode( $answers ) );

		// Bench's pick writes design/pick.json and design/lineage.json;
		// --answers records the pick in design.json.
		file_put_contents(
			"$des/pick.json",
			(string) json_encode(
				[
					'seed'      => 7,
					'picked'    => 't3',
					'made_by'   => 'blockstudio-bench 0.7.0',
					'picked_at' => '2026-12-09T17:00:00Z',
				]
			)
		);
		file_put_contents( "$des/lineage.json", (string) json_encode( [ 'entries' => [ [ 'id' => 'own-001', 'kind' => 'owner', 'ships' => false ] ] ] ) );

		[ $code, $out ] = self::tool( $site, 'design.php --answers=answers.json --sketch=a' );
		$this->assertSame( 0, $code, "sketch: $out" );
		$this->assertStringContainsString( '--wp--preset--color--base: #f4efe6;', (string) file_get_contents( "$des/a.css" ) );
		$this->assertSame( $before, (string) file_get_contents( "$dir/theme.json" ), 'a sketch changes nothing' );

		[ $code, $out ] = self::tool( $site, 'design.php --answers=answers.json --apply' );
		$this->assertSame( 0, $code, "first apply: $out" );
		$theme = self::json( "$dir/theme.json" );
		$this->assertSame( '#f4efe6', $theme['settings']['color']['palette'][0]['color'], 'first apply: the proposal\'s tokens are in theme.json' );
		$this->assertArrayNotHasKey( 'dark', $theme['settings']['custom'] );
		$this->assertSame( '0', $theme['settings']['custom']['radius']['md'] );
		$this->assertArrayNotHasKey( 'tokens', self::json( "$des/design.json" ), 'first apply: the seed holds no colours, fonts or sizes' );
		[ $code, $out ] = self::tool( $site, 'theme:scripts/check.php' );
		$this->assertStringNotContainsString( 'tailwind.css', $out, 'first apply: tailwind.css follows theme.json' );
		$this->assertStringNotContainsString( 'theme.json', $out );
		[ $code, $out ] = self::tool( $site, 'check.php' );
		$this->assertSame( 1, $code, 'first apply: the design check fails while the stubs are stubs' );
		$this->assertStringContainsString( 'theme/blockstudio/card-list/index.php: is still the stub', $out, 'first apply: the design check names each stub' );
		$this->assertStringContainsString( 'theme/pages/about/index.php: still has [write: ...]', $out, 'first apply: and each page still waiting for copy' );
		$home = (string) file_get_contents( "$dir/pages/home/index.php" );
		$this->assertStringContainsString( '<bs:sample-card-opening', $home, 'first apply: a fresh project\'s home page is scaffolded from the seed' );
		$this->assertStringNotContainsString( 'sample-hero', $home, 'first apply: no reference-only block is placed' );
		$this->assertDirectoryExists( "$dir/blockstudio/faq", 'first apply: a reused block comes back' );
		$this->assertDirectoryDoesNotExist( "$dir/blockstudio/hero", 'first apply: a block that is not reused stays in reference/' );
		$this->assertFileExists( "$dir/blockstudio/card-list/index.php", 'first apply: a stub for each block the seed names' );
		$this->assertStringContainsString( '<bs:sample-page-title', (string) file_get_contents( "$dir/pages/about/index.php" ), 'first apply: inner pages stand in the page frame' );
		$this->assertArrayNotHasKey( 'scaffold', self::json( "$des/design.json" ), 'first apply: leave to replace the home page is used once' );
		$this->assertSame( self::version(), self::json( "$des/design.json" )['origin']['version'] ?? null, 'first apply: the seed keeps the release it started from' );
		$this->assertSame( [ 'seed' => 7, 'candidate' => 't3' ], self::json( "$des/design.json" )['roll'] ?? null, 'first apply: the seed keeps the roll the picked design came from' );
		$this->assertSame( [ 'site_title' => 'Sample Studio' ], self::json( "$dir/scripts/deploy.json" ), 'first apply: the deploy gets the site title in a file the zip carries' );
		$this->assertMatchesRegularExpression( '/^ \* Description: The theme for Sample Studio: /m', (string) file_get_contents( "$dir/style.css" ), 'first apply: the theme says what the business is, not what the boilerplate is' );
		$this->assertSame( [ 'contact' => [ 'method' => 'email', 'value' => 'hello@sample.example' ] ], self::json( "$dir/site.json" ), 'first apply: the blocks get the contact in a file the zip carries' );

		$authored = "<bs:sample-card-opening />\n<bs:sample-card-list />\n<bs:sample-faq heading=\"What people ask\" />\n";
		file_put_contents( "$dir/pages/home/index.php", $authored );
		[ $code, $out ] = self::tool( $site, 'design.php --apply' );
		$this->assertSame( 0, $code, "second apply: $out" );
		$this->assertSame( $authored, (string) file_get_contents( "$dir/pages/home/index.php" ), 'second apply: an edited home page is kept byte for byte' );
	}

	public function test_a_new_projects_home_page_edited_before_the_design_is_kept(): void {
		$site = $this->copy();
		$dir  = "$site/theme";
		$des  = "$site/design";
		self::tool( $site, 'new-project.php --name="Sample Studio" --slug=sample-studio-theme --ns=sample' );
		$seed                      = self::json( "$des/design.json" );
		$edited                    = file_get_contents( "$dir/pages/home/index.php" ) . "<p>Written before the design step.</p>\n";
		file_put_contents( "$dir/pages/home/index.php", $edited );
		$seed['status']            = 'adopted';
		$seed['home']['entries']   = [ [ 'block' => 'hero', 'job' => 'Opens.' ] ];
		file_put_contents( "$des/design.json", (string) json_encode( $seed ) );

		[ $code, $out ] = self::tool( $site, 'design.php --apply' );
		$this->assertSame( 0, $code, "apply: $out" );
		$this->assertSame( $edited, (string) file_get_contents( "$dir/pages/home/index.php" ), 'apply: a home page that is no longer the file the project started with is kept' );
	}
}
