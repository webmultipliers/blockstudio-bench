<?php
/**
 * Tests for lib.php: what theme.json must hold whatever its values are, the
 * rules for a designed site's seed, and how the check measures a site
 * against the boilerplate. Tests that read the theme's own files use
 * BENCH_THEME (a blockstudio-theme checkout) and are skipped without it.
 *
 * @package blockstudio-bench
 */

namespace Bench\Tests;

use PHPUnit\Framework\TestCase;
use Bench\Design;
use Bench\Tokens;

final class DesignTest extends TestCase {

	/**
	 * A seed as an agent writes one: no colours, fonts or sizes in it.
	 *
	 * @return array<mixed>
	 */
	private static function seed(): array {
		return [
			'status' => 'set',
			'site'   => [ 'contact' => [ 'method' => 'none' ] ],
		];
	}

	public function test_the_themes_own_theme_json_holds_every_name_the_blocks_read(): void {
		$this->assertSame( [], Design\token_problems( self::read( 'theme.json' ), self::theme() ) );
	}

	public function test_token_problems_name_what_is_missing_and_judge_no_value(): void {
		$theme = self::known();

		// Any colours, sizes and fonts pass, as long as each name has one.
		$own = Design\overlay(
			$theme,
			[
				'settings' => [
					'color'  => [ 'palette' => array_map( static fn ( string $role ): array => [ 'slug' => $role, 'name' => $role, 'color' => '#123456' ], Design\ROLES ) ],
					'custom' => [ 'radius' => [ 'sm' => '0', 'md' => '0', 'lg' => '0', 'full' => '0' ] ],
				],
			]
		);
		$this->assertSame( [], Design\token_problems( $own ) );

		$palette = array_values( array_filter( (array) Design\get( $theme, 'settings.color.palette' ), static fn ( array $c ): bool => 'on-accent' !== $c['slug'] ) );
		$this->assertStringContainsString( 'no #hex colour for `on-accent`', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'color' => [ 'palette' => $palette ] ] ] ) ) ) );

		$this->assertStringContainsString( 'settings.custom.dark has no #hex colour for `line`', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'custom' => [ 'dark' => [ 'line' => null ] ] ] ] ) ) ) );
		$this->assertSame( [], Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'custom' => [ 'dark' => null, 'scheme' => 'light' ] ] ] ) ) );
		$this->assertStringContainsString( 'is "light" but settings.custom.dark is set', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'custom' => [ 'scheme' => 'light' ] ] ] ) ) ) );

		$this->assertStringContainsString( '["on-primary", "primary", 4.5]', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'custom' => [ 'contrast' => [ [ 'contrast', 'base', 4.5 ] ] ] ] ] ) ) ) );

		$sizes = array_slice( (array) Design\get( $theme, 'settings.typography.fontSizes' ), 0, 4 );
		$this->assertStringContainsString( 'settings.typography.fontSizes has no xx-large, huge', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'typography' => [ 'fontSizes' => $sizes ] ] ] ) ) ) );

		$families = (array) Design\get( $theme, 'settings.typography.fontFamilies' );
		$families[0]['fontFace'] = [ [ 'fontFamily' => 'X', 'src' => [ 'file:./assets/fonts/not-there.woff2' ] ] ];
		$this->assertStringContainsString( 'assets/fonts/not-there.woff2', implode( "\n", Design\token_problems( Design\overlay( $theme, [ 'settings' => [ 'typography' => [ 'fontFamilies' => $families ] ] ] ), self::theme() ) ) );
	}

	public function test_a_colour_used_only_as_a_ground_need_not_pass_as_text(): void {
		$always = array_map( static fn ( array $pair ): array => array_slice( $pair, 0, 3 ), Design\required_contrast( [] ) );
		$theme  = Design\overlay( self::known(), [ 'settings' => [ 'custom' => [ 'contrast' => $always ] ], 'styles' => null ] );

		// No style and no block sets primary or accent as text: the seven pairs are enough.
		$this->assertCount( 7, $always );
		$this->assertSame( [], Design\token_problems( $theme ) );
		$this->assertSame( [], Design\text_roles( $theme ) );

		// Links in accent: accent must now read on the page and on the quiet band.
		$linked = Design\overlay( $theme, [ 'styles' => [ 'elements' => [ 'link' => [ 'color' => [ 'text' => 'var(--wp--preset--color--accent)' ] ] ] ] ] );
		$said   = implode( "\n", Design\token_problems( $linked ) );
		$this->assertStringContainsString( '["accent", "base", 4.5]', $said );
		$this->assertStringContainsString( '["accent", "surface", 4.5]', $said );
		$this->assertStringContainsString( 'styles.elements.link.color.text', $said );
		$this->assertStringNotContainsString( '["primary", "surface"', $said );

		// on-accent is not accent, and a ground is not a text colour.
		$ground = Design\overlay( $theme, [ 'styles' => [ 'elements' => [ 'button' => [ 'color' => [ 'background' => 'var(--wp--preset--color--accent)', 'text' => 'var(--wp--preset--color--on-accent)' ] ] ] ] ] );
		$this->assertSame( [], Design\token_problems( $ground ) );
	}

	public function test_a_block_that_sets_a_ground_colour_as_text_is_found(): void {
		$dir = sys_get_temp_dir() . '/text-roles-' . bin2hex( random_bytes( 4 ) );
		mkdir( "$dir/blockstudio/one", 0755, true );
		file_put_contents( "$dir/blockstudio/one/index.php", '<p class="bg-accent text-on-accent underline decoration-accent">x</p>' );
		file_put_contents( "$dir/blockstudio/one/style.css", '.one { background-color: var(--wp--preset--color--accent); border-color: var(--wp--preset--color--primary); }' );
		$this->assertSame( [], Design\text_roles( [], $dir ) );

		file_put_contents( "$dir/blockstudio/one/index.php", '<p class="text-accent">x</p>' );
		file_put_contents( "$dir/blockstudio/one/style.css", '.one a { color: var(--wp--preset--color--primary); }' );
		$this->assertSame( [ 'accent' => 'blockstudio/one/index.php', 'primary' => 'blockstudio/one/style.css' ], Design\text_roles( [], $dir ) );

		array_map( 'unlink', (array) glob( "$dir/blockstudio/one/*" ) );
		rmdir( "$dir/blockstudio/one" );
		rmdir( "$dir/blockstudio" );
		rmdir( $dir );
	}

	public function test_what_ships_is_credited_and_references_never_ship(): void {
		$this->assertSame( 'Archivo, under the SIL Open Font License 1.1.', Design\font_credit( 'Archivo', (string) file_get_contents( self::theme() . '/assets/fonts/archivo-OFL.txt' ) ) );
		$this->assertSame( [], Design\lineage_problems( [ 'entries' => [ [ 'id' => 'r1', 'kind' => 'reference', 'ships' => false ] ] ], false ) );
		$owner = [ 'id' => 'own-001', 'kind' => 'owner', 'ships' => true ];
		$this->assertStringContainsString( 'no `credit`', implode( "\n", Design\lineage_problems( [ 'entries' => [ $owner ] ], true ) ) );
		$this->assertStringContainsString( 'pages/credits', implode( "\n", Design\lineage_problems( [ 'entries' => [ [ 'credit' => 'Photo: the owner.' ] + $owner ] ], false ) ) );
		$this->assertSame( [], Design\lineage_problems( [ 'entries' => [ [ 'credit' => 'Photo: the owner.' ] + $owner ] ], true ) );
		$this->assertStringContainsString( 'never part of the site', implode( "\n", Design\lineage_problems( [ 'entries' => [ [ 'id' => 'r1', 'kind' => 'reference', 'ships' => true ] ] ], true ) ) );
	}

	public function test_overlay_merges_keys_and_replaces_lists(): void {
		$theme = [ 'settings' => [ 'color' => [ 'palette' => [ 1, 2, 3 ] ], 'custom' => [ 'radius' => [ 'sm' => 'a', 'md' => 'b' ], 'dark' => [ 'base' => '#000000' ] ] ], 'styles' => [ 'x' => 1 ] ];
		$out   = Design\overlay( $theme, [ 'settings' => [ 'color' => [ 'palette' => [ 9 ] ], 'custom' => [ 'radius' => [ 'md' => 'c' ], 'dark' => null ] ] ] );

		$this->assertSame( [ 9 ], $out['settings']['color']['palette'] );
		$this->assertSame( [ 'sm' => 'a', 'md' => 'c' ], $out['settings']['custom']['radius'] );
		$this->assertArrayNotHasKey( 'dark', $out['settings']['custom'] );
		$this->assertSame( [ 'x' => 1 ], $out['styles'] );
	}

	public function test_the_seed_holds_no_colours_fonts_or_sizes(): void {
		$this->assertStringContainsString( 'studio design', Design\problems( [ 'status' => 'new' ] )[0] );

		$seed            = self::designed();
		$seed['palette'] = [ 'primary' => '#123456' ];
		$seed['type']    = [ 'display' => 'anything' ];
		$problems        = implode( "\n", Design\problems( $seed ) );

		$this->assertStringContainsString( 'design.json has `palette`', $problems );
		$this->assertStringContainsString( 'design.json has `type`', $problems );
		$this->assertStringNotContainsString( '`shape`', $problems );
	}

	public function test_a_sketch_stylesheet_carries_the_proposals_tokens(): void {
		$theme = Design\overlay( self::known(), [ 'settings' => [ 'custom' => [ 'radius' => [ 'md' => '3px' ] ] ] ] );
		$css   = Design\sketch_css( $theme, '../../assets/fonts' );

		$this->assertStringContainsString( '--wp--preset--color--primary: #1d4ed8;', $css );
		$this->assertStringContainsString( '--wp--custom--radius--md: 3px;', $css );
		$this->assertStringContainsString( 'url("../../assets/fonts/sample-sans.woff2")', $css );
		$this->assertStringContainsString( '--wp--preset--spacing--', $css );
		$this->assertStringContainsString( '.dark {', $css );

		// A fluid size is written as the site will print it, so a sketch at phone width is true.
		foreach ( (array) Design\get( $theme, 'settings.typography.fontSizes' ) as $size ) {
			$name = '--wp--preset--font-size--' . Tokens\kebab( (string) $size['slug'] );
			if ( is_array( $size['fluid'] ?? null ) && $size['fluid']['min'] !== $size['fluid']['max'] ) {
				$this->assertStringContainsString( "$name: clamp({$size['fluid']['min']}, calc({$size['fluid']['min']} + (100vw - 20rem) * ", $css, (string) $size['slug'] );
			} else {
				$this->assertStringContainsString( "$name: {$size['size']};", $css, (string) $size['slug'] );
			}
		}
	}

	/**
	 * The theme's own theme.json with known colours, scheme and fonts laid
	 * over it, so a test that names a value passes in every project, not
	 * only while theme.json holds the boilerplate's demo values.
	 *
	 * @return array<mixed>
	 */
	private static function known(): array {
		$palette = [];
		$dark    = [];
		foreach ( Design\ROLES as $i => $role ) {
			$palette[]     = [ 'slug' => $role, 'name' => $role, 'color' => 'primary' === $role ? '#1d4ed8' : sprintf( '#%02x%02x%02x', 20 * $i, 20 * $i, 20 * $i ) ];
			$dark[ $role ] = sprintf( '#%02x%02x%02x', 250 - 20 * $i, 250 - 20 * $i, 250 - 20 * $i );
		}
		$families = [];
		foreach ( [ 'sans', 'display', 'mono' ] as $slug ) {
			$families[] = [ 'slug' => $slug, 'name' => $slug, 'fontFamily' => 'system-ui, sans-serif' ];
		}
		$families[0]['fontFamily'] = '"Sample Sans", system-ui, sans-serif';
		$families[0]['fontFace']   = [ [ 'fontFamily' => 'Sample Sans', 'fontWeight' => '100 900', 'fontStyle' => 'normal', 'src' => [ 'file:./assets/fonts/sample-sans.woff2' ] ] ];

		return Design\overlay(
			self::read( 'theme.json' ),
			[
				'settings' => [
					'color'      => [ 'palette' => $palette ],
					'typography' => [ 'fontFamilies' => $families ],
					'custom'     => [
						'scheme'   => 'light-dark',
						'dark'     => $dark,
						'contrast' => array_map( static fn ( array $pair ): array => array_slice( $pair, 0, 3 ), Design\required_contrast( self::read( 'theme.json' ) ) ),
					],
				],
			]
		);
	}

	/** The theme checkout the tests read (BENCH_THEME); skips the test without one. */
	private static function theme(): string {
		$theme = rtrim( (string) getenv( 'BENCH_THEME' ), '/' );
		if ( '' === $theme || ! is_file( "$theme/theme.json" ) ) {
			self::markTestSkipped( 'Set BENCH_THEME to a blockstudio-theme checkout.' );
		}
		return $theme;
	}

	/**
	 * A JSON file from the theme checkout.
	 *
	 * @return array<mixed>
	 */
	private static function read( string $path ): array {
		return (array) json_decode( (string) file_get_contents( self::theme() . '/' . $path ), true );
	}

	/**
	 * A JSON file of the site tools.
	 *
	 * @return array<mixed>
	 */
	private static function tool_json( string $name ): array {
		return (array) json_decode( (string) file_get_contents( dirname( __DIR__ ) . '/' . $name ), true );
	}

	public function test_story_reads_the_block_that_does_each_sections_job(): void {
		$source = <<<'HTML'
			<!-- A comment with <bs:starter-quote /> in it is skipped. -->
			<bs:starter-hero layout="split" heading="Hi" />
			<bs:starter-section layout="split">
				<h2>Why</h2>
				<p>Words.</p>
			</bs:starter-section>
			<bs:starter-section tone="surface">
				<bs:starter-steps heading="How" />
				<bs:starter-cards />
			</bs:starter-section>
			<block name="core/group"><p>Plain</p></block>
			HTML;

		$this->assertSame(
			[
				[ 'block' => 'hero', 'layout' => 'split' ],
				[ 'block' => 'section', 'layout' => 'split' ],
				[ 'block' => 'steps', 'layout' => '' ],
				[ 'block' => 'block', 'layout' => '' ],
			],
			Design\story( $source, 'starter' )
		);
	}

	public function test_story_counts_a_placed_pattern_as_its_own_sections(): void {
		$patterns = sys_get_temp_dir() . '/starter-story-' . getmypid();
		@mkdir( "$patterns/booking-steps", 0777, true ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- may exist from an earlier run.
		file_put_contents( "$patterns/booking-steps/index.php", '<bs:starter-section><bs:starter-steps heading="Next" /></bs:starter-section>' );

		$source = '<bs:starter-hero layout="split" /><block name="core/pattern" slug="blockstudio/starter-booking-steps" /><block name="core/pattern" slug="blockstudio/starter-missing" />';

		$this->assertSame(
			[
				[ 'block' => 'hero', 'layout' => 'split' ],
				[ 'block' => 'steps', 'layout' => '' ],
				[ 'block' => 'block', 'layout' => '' ],
			],
			Design\story( $source, 'starter', $patterns )
		);
		$this->assertSame( 'block', Design\story( $source, 'starter' )[1]['block'], 'Without the folder a pattern is an unknown section.' );
	}

	public function test_set_attribute_replaces_or_adds_one_attribute(): void {
		$source = '<bs:starter-site-header layout="bar" />';

		$this->assertSame( '<bs:starter-site-header layout="centred" />', Design\set_attribute( $source, 'bs:starter-site-header', 'layout', 'centred' ) );
		$this->assertSame( 'centred', Design\part_layout( Design\set_attribute( $source, 'bs:starter-site-header', 'layout', 'centred' ), 'bs:starter-site-header', 'bar' ) );
		$this->assertSame( 'bar', Design\part_layout( '<bs:starter-site-header />', 'bs:starter-site-header', 'bar' ) );
	}

	public function test_the_baseline_is_the_theme_as_it_ships(): void {
		// baseline.json is Bench's copy of the boilerplate's look. A theme
		// release that changes its palette, type or home page must change
		// it here too, or every new site is measured against an old theme.
		$theme = self::theme();
		$home  = Design\story( (string) file_get_contents( "$theme/pages/home/index.php" ), 'starter', "$theme/bs-patterns" );

		$now = Design\fingerprint( self::read( 'theme.json' ), $home );

		$this->assertSame(
			array_intersect_key( self::tool_json( 'baseline.json' ), $now ),
			$now,
			'site-tools/baseline.json no longer matches blockstudio-theme: update its palette, families, sizes and home.'
		);
	}

	public function test_differs_needs_real_moves_on_each_axis(): void {
		$baseline = self::tool_json( 'baseline.json' );

		$this->assertSame( [ 'palette' => false, 'type' => false, 'home' => false ], Design\differs( $baseline, $baseline ) );

		$recoloured                        = $baseline;
		$recoloured['palette']['primary']  = '#be123c';
		$this->assertFalse( Design\differs( $recoloured, $baseline )['palette'], 'A new primary alone is the boilerplate in new colours.' );

		$recoloured['palette']['surface'] = '#e8dcc6';
		$recoloured['palette']['line']    = '#c9b48f';
		$this->assertTrue( Design\differs( $recoloured, $baseline )['palette'] );

		$swapped         = $baseline;
		$swapped['home'] = array_reverse( $baseline['home'] );
		$this->assertTrue( Design\differs( $swapped, $baseline )['home'] );

		$one            = $baseline;
		$one['home'][0] = 'hero:split';
		$this->assertFalse( Design\differs( $one, $baseline )['home'], 'One changed section is not a different home page.' );
	}

	public function test_json_keeps_short_lists_on_one_line(): void {
		$this->assertSame( "{\n\t\"a\": [ 1, 2 ],\n\t\"b\": {\n\t\t\"c\": \"d\"\n\t}\n}", Design\json( [ 'a' => [ 1, 2 ], 'b' => [ 'c' => 'd' ] ] ) );
	}
	public function test_the_inner_page_frame_is_the_sites_own_and_is_not_a_pages_section(): void {
		$seed          = self::designed();
		$seed['inner'] = Design\FRAME;
		$site          = self::site();
		$this->assertStringContainsString( 'inner names "page-title", but blockstudio/page-title/ does not exist', implode( "\n", Design\site_problems( $seed, $site ) ) );

		$site['blocks']         = array_merge( $site['blocks'], [ 'page-title', 'page-body' ] );
		$site['pages']['paper'] = [ 'page-title', 'page-body', 'paper-swatches' ];
		$site['pages']['order'] = [ 'page-title', 'page-body' ];
		$this->assertSame( [], Design\site_problems( $seed, $site ), 'A plain page inside the frame passes with its reason.' );

		$site['pages']['about'] = [ 'page-title', 'page-body' ];
		$problems               = implode( "\n", Design\site_problems( $seed, $site ) );
		$this->assertStringContainsString( 'pages/about has no section from a block of this site\'s (its title and text column are on every page', $problems );

		unset( $seed['inner'] );
		$this->assertStringNotContainsString( 'pages/about', implode( "\n", Design\site_problems( $seed, $site ) ), 'A seed without inner is checked as before.' );

		$seed['inner'] = [ 'title' => 'hero', 'body' => 'masthead' ];
		$problems      = implode( "\n", Design\concept_problems( $seed ) );
		$this->assertStringContainsString( 'inner.title is "hero", one of the boilerplate\'s blocks', $problems );
		$this->assertStringContainsString( 'inner.body is "masthead", which is the header or footer block', $problems );
	}

	public function test_a_designed_site_says_how_people_reach_it(): void {
		$seed       = self::designed();
		$about      = static fn ( array $seed ): string => implode( "\n", array_filter( Design\problems( $seed ), static fn ( string $p ): bool => str_contains( $p, 'site.contact' ) ) );

		unset( $seed['site']['contact'] );
		$this->assertStringContainsString( 'site.contact is missing', $about( $seed ), 'A designed site says how people reach it, or that they do not.' );

		$seed['site']['contact'] = [ 'method' => 'pigeon' ];
		$this->assertStringContainsString( 'site.contact.method is "pigeon"', $about( $seed ) );
		$seed['site']['contact'] = [ 'method' => 'email' ];
		$this->assertStringContainsString( 'site.contact.value is missing', $about( $seed ) );
		$seed['site']['contact'] = [ 'method' => 'none' ];
		$this->assertSame( '', $about( $seed ) );
		$seed['site']['contact'] = [ 'method' => 'email', 'value' => 'studio@example.com' ];
		$this->assertSame( '', $about( $seed ) );
	}

	public function test_a_placeholder_contact_is_a_caution(): void {
		foreach ( [ 'hi@shop.example', 'studio@example.com', 'https://example.org/contact', 'a@b.test', '(503) 555-0142' ] as $value ) {
			$this->assertTrue( Design\placeholder_contact( $value ), $value );
		}
		foreach ( [ 'hi@ashandtallow.com', '/contact/', '(503) 555-1234', 'me@examples.com' ] as $value ) {
			$this->assertFalse( Design\placeholder_contact( $value ), $value );
		}
		$seed                    = self::seed();
		$seed['site']['contact'] = [ 'method' => 'email', 'value' => 'workshop@ashandtallow.example' ];
		$this->assertStringContainsString( 'placeholder', implode( ' ', Design\cautions( $seed ) ) );
	}

	public function test_copy_standing_in_for_a_missing_fact_is_found(): void {
		$cases = [
			'Date coming soon.'                                  => [ 'Date coming soon' ],
			'"default": "Names coming soon"'                     => [ 'Names coming soon' ],
			'The address goes up here.'                          => [ 'goes up here' ],
			'Hours: TBA. Line-up to be announced.'               => [ 'to be announced', 'TBA' ],
			'Lorem ipsum dolor'                                  => [ 'Lorem ipsum' ],
		];
		foreach ( $cases as $source => $want ) {
			foreach ( $want as $phrase ) {
				$this->assertContains( $phrase, Design\stand_ins( $source ), $source );
			}
		}
		foreach ( [ 'Open Monday to Friday, 9 to 5.', 'Call us today.', 'Book soon: spring fills up.', 'Tbilisi Bakery', 'a placeholder slot for the photo' ] as $fine ) {
			$this->assertSame( [], Design\stand_ins( $fine ), $fine );
		}
	}

	public function test_the_theme_description_names_the_business(): void {
		$seed = [ 'site' => [ 'name' => 'Ash & Tallow', 'business' => "A small workshop\n in Portland */ making tools." ] ];
		$this->assertSame( "The theme for Ash & Tallow: a small workshop in Portland *\u{2009}/ making tools.", Design\theme_description( $seed ) );
		$this->assertSame( '', Design\theme_description( [ 'site' => [ 'name' => 'X' ] ] ) );
	}

	public function test_a_closing_cta_above_a_statement_footer_is_a_caution(): void {
		$seed                    = self::seed();
		$seed['home']['entries'] = [ [ 'block' => 'hero', 'job' => 'a' ], [ 'block' => 'cta', 'job' => 'b' ] ];

		$seed['footer']['layout'] = 'statement';
		$this->assertCount( 1, Design\cautions( $seed ) );

		$seed['footer']['layout'] = 'compact';
		$this->assertSame( [], Design\cautions( $seed ) );

		$seed['footer']['layout']  = 'statement';
		$seed['home']['entries'][] = [ 'block' => 'faq', 'job' => 'c' ];
		$this->assertSame( [], Design\cautions( $seed ) );
	}

	/**
	 * A designed site's seed, as an agent writes it for a letterpress studio.
	 *
	 * @return array<mixed>
	 */
	private static function designed(): array {
		$seed            = self::seed();
		$seed['concept'] = [
			'idea'  => 'A printer\'s specimen sheet.',
			'moves' => [
				[ 'what' => 'Crop marks at the four corners', 'where' => 'home#open', 'block' => 'specimen-opening' ],
				[ 'what' => 'A debossed wordmark', 'where' => 'header', 'block' => 'masthead' ],
				[ 'what' => 'Paper stocks shown as swatches', 'where' => 'paper', 'block' => 'paper-swatches' ],
			],
		];
		$seed['header']  = [ 'block' => 'masthead', 'action' => true ];
		$seed['footer']  = [ 'block' => 'colophon' ];
		$seed['reuse']   = [ 'faq' => 'Plain questions; the disclosure is exactly right.' ];
		$seed['home']    = [
			'entries' => [
				[ 'id' => 'open', 'block' => 'specimen-opening', 'job' => 'Shows a couple that every sheet is printed by hand.' ],
				[ 'id' => 'work', 'block' => 'editions-index', 'job' => 'Lets a visitor find their kind of commission.' ],
				[ 'id' => 'questions', 'block' => 'faq', 'job' => 'Answers what people ask before ordering.' ],
			],
		];
		$seed['pages']   = [
			[ 'slug' => 'paper', 'title' => 'Paper', 'purpose' => 'The stocks.' ],
			[ 'slug' => 'editions', 'title' => 'Editions', 'purpose' => 'The work.', 'shares' => 'The index is what this page is for.' ],
			[ 'slug' => 'order', 'title' => 'Order', 'purpose' => 'How to begin.', 'plain' => 'What to send and one link.' ],
		];
		return $seed;
	}

	/**
	 * The files of a theme that matches designed().
	 *
	 * @return array{blocks: list<string>, home: list<array{block: string, layout: string, top: string}>, header: list<string>, footer: list<string>, pages: array<string, list<string>>, header_source: string, jobs: array<string, string>}
	 */
	private static function site(): array {
		return [
			'blocks'        => [ 'masthead', 'colophon', 'specimen-opening', 'editions-index', 'paper-swatches', 'faq', 'brand', 'list-intro' ],
			'home'          => [
				[ 'block' => 'specimen-opening', 'layout' => '', 'top' => 'specimen-opening' ],
				[ 'block' => 'editions-index', 'layout' => '', 'top' => 'editions-index' ],
				[ 'block' => 'faq', 'layout' => '', 'top' => 'faq' ],
			],
			'header'        => [ 'masthead' ],
			'footer'        => [ 'colophon' ],
			'pages'         => [
				'home'     => [ 'specimen-opening', 'editions-index', 'faq' ],
				'paper'    => [ 'paper-swatches' ],
				'editions' => [ 'editions-index' ],
				'order'    => [],
				'blog'     => [],
			],
			'header_source' => '<a data-header-action href="/order/">Start</a>',
			'jobs'          => array_map( static fn ( $entry ): string => Design\str( (array) $entry, 'job' ), self::tool_json( 'reference.json' ) ),
		];
	}

	public function test_a_designed_seed_and_its_theme_pass(): void {
		$this->assertSame( [], Design\problems( self::designed() ) );
		$this->assertSame( [], Design\site_problems( self::designed(), self::site() ) );
	}

	public function test_a_move_names_a_visible_thing_a_place_and_a_block(): void {
		$seed                        = self::designed();
		$seed['concept']['moves'][0] = 'Warm, inviting sections';
		$seed['concept']['moves'][1] = [ 'what' => 'A friendly opening', 'block' => 'masthead' ];
		$seed['concept']['moves'][2] = [ 'what' => 'Swatches', 'where' => 'somewhere nice', 'block' => 'paper-swatches' ];
		$problems                    = implode( "\n", Design\concept_problems( $seed ) );

		$this->assertStringContainsString( 'concept.moves[0] ("Warm, inviting sections") lacks what, where, block', $problems );
		$this->assertStringContainsString( 'concept.moves[1] ("A friendly opening") lacks where', $problems );
		$this->assertStringContainsString( 'concept.moves[2] ("Swatches") is at "somewhere nice"', $problems );

		$seed['concept']['moves'] = array_slice( self::designed()['concept']['moves'], 0, 2 );
		$this->assertStringContainsString( 'concept.moves has 2 move(s)', implode( "\n", Design\concept_problems( $seed ) ) );

		$seed                        = self::designed();
		$seed['concept']['moves'][0] = [ 'what' => 'Crop marks', 'where' => 'home#nowhere', 'block' => 'specimen-opening' ];
		$this->assertStringContainsString( 'no section with that id', implode( "\n", Design\concept_problems( $seed ) ) );
	}

	public function test_the_concept_reaches_an_inner_page(): void {
		$this->assertStringNotContainsString( 'none on an inner page', implode( "\n", Design\concept_problems( self::designed() ) ), 'a move on the paper page, in a block of its own' );

		// The same move pointed at a home section placed again on that page.
		$seed                        = self::designed();
		$seed['concept']['moves'][2] = [ 'what' => 'The editions index again', 'where' => 'editions', 'block' => 'editions-index' ];
		$this->assertStringContainsString( 'concept.moves has none on an inner page (paper, editions)', implode( "\n", Design\concept_problems( $seed ) ) );

		// The page's title block is the frame every page has.
		$seed['inner']               = [ 'title' => 'sheet-head' ];
		$seed['concept']['moves'][2] = [ 'what' => 'A sheet head on the paper page', 'where' => 'paper', 'block' => 'sheet-head' ];
		$this->assertStringContainsString( 'none on an inner page', implode( "\n", Design\concept_problems( $seed ) ) );

		// A site whose other pages are all plain has no inner page to carry one.
		$seed                        = self::designed();
		$seed['concept']['moves'][2] = [ 'what' => 'A colophon', 'where' => 'footer', 'block' => 'colophon' ];
		$seed['footer']              = [ 'block' => 'colophon' ];
		$seed['pages']               = [ [ 'slug' => 'order', 'title' => 'Order', 'purpose' => 'How to begin.', 'plain' => 'What to send and one link.' ] ];
		$this->assertStringNotContainsString( 'none on an inner page', implode( "\n", Design\concept_problems( $seed ) ) );
	}

	public function test_the_contact_is_kept_in_one_place(): void {
		$seed = self::designed();
		$seed['site']['contact'] = [ 'method' => 'email', 'value' => 'press@sample.example', 'note' => 'ignored' ];
		$this->assertSame( [ 'method' => 'email', 'value' => 'press@sample.example' ], Design\site_contact( $seed ), 'site.json carries the method and the value' );

		$sources = [
			'blockstudio/order-notes/block.json' => '{"default": "press@sample.example"}',
			'blockstudio/colophon/index.php'     => '<?php $c = \\Starter\\Site\\contact(); ?>',
			'parts/footer/index.php'             => '<a href="mailto:press@sample.example">Write</a>',
		];
		$this->assertSame( [ 'blockstudio/order-notes/block.json', 'parts/footer/index.php' ], Design\typed_contact( $seed, $sources ) );

		$seed['site']['contact'] = [ 'method' => 'none' ];
		$this->assertSame( [], Design\typed_contact( $seed, $sources ), 'no contact, nothing to find' );
	}

	public function test_the_header_is_always_the_sites_own_and_reuse_needs_a_reason(): void {
		$seed                    = self::designed();
		$seed['header']['block'] = 'site-header';
		$seed['reuse']           = [ 'faq' => '', 'site-header' => 'It is fine.', 'brand' => 'No.' ];
		$problems                = implode( "\n", Design\concept_problems( $seed ) );

		$this->assertStringContainsString( 'A site\'s header is always its own', $problems );
		$this->assertStringContainsString( 'reuse.faq needs its reason', $problems );
		$this->assertStringContainsString( 'reuse.site-header: only', $problems );
		$this->assertStringContainsString( 'reuse.brand: only', $problems );

		$seed          = self::designed();
		$seed['reuse'] = [];
		$this->assertStringContainsString( 'blockstudio/faq/ is the boilerplate\'s block, used unchanged, with no reason', implode( "\n", Design\site_problems( $seed, self::site() ) ) );
	}

	public function test_sections_are_counted_by_their_top_level_block(): void {
		$seed = self::designed();
		$site = self::site();

		// The opening is a reference block.
		$site['blocks'][] = 'hero';
		$seed['reuse']   += [ 'hero' => 'Reason.' ];
		$site['home'][0]  = [ 'block' => 'hero', 'layout' => 'stack', 'top' => 'hero' ];
		$problems         = implode( "\n", Design\site_problems( $seed, $site ) );
		$this->assertStringContainsString( 'the home page opens with "hero"', $problems );
		$this->assertStringContainsString( '2 of 3 home sections are not this site\'s own', $problems );

		// A site block wrapped in the boilerplate's band is the band's section.
		$site             = self::site();
		$site['home'][1]  = [ 'block' => 'editions-index', 'layout' => '', 'top' => 'section' ];
		$this->assertStringContainsString( '2 of 3 home sections are not this site\'s own (editions-index inside the boilerplate\'s section, faq)', implode( "\n", Design\site_problems( $seed, $site ) ) );

		// One reference section in three is within the third.
		$this->assertSame( [], Design\site_problems( self::designed(), self::site() ) );
	}

	public function test_a_job_is_not_a_reference_blocks_job(): void {
		$seed                               = self::designed();
		$seed['home']['entries'][1]['job'] = 'A numbered process';
		$this->assertStringContainsString( 'home.entries[1] (editions-index) has the job of the boilerplate\'s steps, word for word', implode( "\n", Design\site_problems( $seed, self::site() ) ) );
	}

	public function test_a_move_is_where_it_says(): void {
		$site                   = self::site();
		$site['pages']['paper'] = [];
		$site['header']         = [];
		$seed                   = self::designed();
		$seed['pages'][0]      += [ 'plain' => 'Short.' ];
		$problems               = implode( "\n", Design\site_problems( $seed, $site ) );

		$this->assertStringContainsString( 'concept.moves[2] ("Paper stocks shown as swatches") is on the paper page, carried by "paper-swatches", but pages/paper does not place that block', $problems );
		$this->assertStringContainsString( 'parts/header does not place header.block ("masthead")', $problems );

		$seed                                 = self::designed();
		$seed['concept']['moves'][0]['block'] = 'editions-index';
		$this->assertStringContainsString( 'is at home#open, carried by "editions-index", but that section\'s block is "specimen-opening"', implode( "\n", Design\site_problems( $seed, self::site() ) ) );
	}

	public function test_a_page_has_a_section_of_the_sites_or_says_why_not(): void {
		$seed = self::designed();
		unset( $seed['pages'][2]['plain'], $seed['pages'][1]['shares'] );
		$site                   = self::site();
		$site['pages']['about'] = [ 'faq' ];
		$problems               = implode( "\n", Design\site_problems( $seed, $site ) );

		$this->assertStringContainsString( 'pages/order has no section from a block of this site\'s', $problems );
		$this->assertStringContainsString( 'pages/about has no section from a block of this site\'s', $problems, 'A reference block is not a section of the site\'s.' );
		$this->assertStringContainsString( 'pages/editions places editions-index, also on the home page', $problems );
		$this->assertStringNotContainsString( 'pages/blog', $problems );
	}

	public function test_the_header_action_carries_its_attribute(): void {
		$site                  = self::site();
		$site['header_source'] = '<a href="/order/">Start</a>';
		$this->assertStringContainsString( 'data-header-action', implode( "\n", Design\site_problems( self::designed(), $site ) ) );
	}

	public function test_sections_report_the_top_level_block_and_placed_finds_every_block(): void {
		$source = '<bs:starter-opening /><bs:starter-section tone="base"><bs:starter-ticket /></bs:starter-section><bs:starter-ticket><bs:starter-cta /></bs:starter-ticket>';
		$this->assertSame(
			[ 'opening', 'section', 'ticket' ],
			array_column( Design\sections( $source, 'starter' ), 'top' )
		);
		$this->assertSame( [ 'opening', 'ticket', 'ticket' ], array_column( Design\sections( $source, 'starter' ), 'block' ) );
		$this->assertSame( [ 'opening', 'section', 'ticket', 'cta' ], Design\placed( $source, 'starter' ) );
	}

	public function test_new_project_moves_the_reference_blocks_and_their_components(): void {
		$script = (string) file_get_contents( dirname( __DIR__ ) . '/new-project.php' );
		$this->assertSame( 1, preg_match( '/\$reference = \[ ([^\]]+) \];/', $script, $m ) );
		$moved = array_map( static fn ( string $name ): string => trim( $name, " '" ), explode( ',', $m[1] ) );
		$want  = array_values( array_unique( array_merge( Design\REFERENCE, ...array_values( Design\NEEDS ) ) ) );
		sort( $moved );
		sort( $want );
		$this->assertSame( $want, $moved );
		foreach ( Design\REFERENCE as $block ) {
			$this->assertArrayHasKey( $block, self::tool_json( 'reference.json' ), $block );
		}
	}

	/**
	 * A reference block's template, wherever this project keeps it.
	 */
	private static function reference_block( string $name ): string {
		foreach ( [ 'blockstudio', 'reference/blockstudio' ] as $dir ) {
			if ( is_file( self::theme() . "/$dir/$name/index.php" ) ) {
				return (string) file_get_contents( self::theme() . "/$dir/$name/index.php" );
			}
		}
		self::fail( "No reference block $name." );
	}

	public function test_a_reference_block_copied_and_renamed_is_a_copy(): void {
		// Calibration case 1: cards with a new name, new variable names and
		// one spacing class changed.
		$cards = self::reference_block( 'cards' );
		$copy  = str_replace( [ '-cards', '_cards', 'gap-m' ], [ '-offers', '_offers', 'gap-l' ], $cards );
		$this->assertNotSame( $cards, $copy );

		$like = Design\likeness( Design\markup_shape( $copy ), Design\markup_shape( $cards ) );
		$this->assertGreaterThanOrEqual( Design\COPY_STRUCTURE, $like['structure'] );
		$this->assertGreaterThanOrEqual( Design\COPY_CLASSES, $like['classes'] );
		$this->assertSame( 'cards', Design\copy_of( $copy, [ 'media' => self::reference_block( 'media' ), 'cards' => $cards ] ) );
	}

	public function test_two_blocks_made_by_the_same_methods_are_not_copies(): void {
		// Calibration case 2: the two closest reference blocks. Both are a
		// heading over a grid of items; neither is a copy of the other.
		$cards    = self::reference_block( 'cards' );
		$features = self::reference_block( 'features' );
		$like     = Design\likeness( Design\markup_shape( $cards ), Design\markup_shape( $features ) );

		$this->assertGreaterThan( 0.7, $like['structure'] );
		$this->assertLessThan( Design\COPY_STRUCTURE, $like['structure'] );
		$this->assertLessThan( Design\COPY_CLASSES, $like['classes'] );
		$this->assertSame( '', Design\copy_of( $cards, [ 'features' => $features, 'media' => self::reference_block( 'media' ) ] ) );
	}

	public function test_markup_shape_reads_elements_and_class_literals_not_php(): void {
		$shape = Design\markup_shape( "<?php\n\$x = '<b>';\n?>\n<div useBlockProps class=\"a b\">\n\t<p class=\"<?php echo \$on ? 'c d' : 'e'; ?>\"><?php echo esc_html( \$x ); ?></p>\n</div>\n" );

		$this->assertSame( [ 'div', 'p' ], $shape['tags'] );
		$this->assertSame( [ 'a', 'b', 'c', 'd', 'e' ], $shape['classes'] );
	}
}
