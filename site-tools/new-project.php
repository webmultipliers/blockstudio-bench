<?php
/**
 * `studio new-project`: turn a fresh copy of blockstudio-theme into a new
 * site's theme. Bench runs it once, while making a site:
 *
 *     studio new-project --site=DIR --name="Acme" --slug=acme --ns=acme \
 *         [--author="Acme Co."] [--author-uri=https://acme.test] [--repo=acme/acme-theme]
 *
 * --site  The site's folder, holding theme/ (the copy to rename).
 * --name  Theme name (style.css, block category, docs).
 * --slug  Theme folder, text domain and Composer package name.
 * --ns    Block namespace and PHP prefix: lowercase letters and digits only,
 *         no dash, written out in full (`acme`, never an abbreviation of it).
 *         Blocks become acme/*, tags <bs:acme-section>, PHP namespace Acme\*,
 *         constants ACME_*, hooks acme_*, CSS classes acme-*.
 * --author, --author-uri  style.css Author and Author URI. Left out, the
 *         starter's values stay, and the summary says so.
 * --repo  GitHub owner/name of the new repository, for Theme URI and the
 *         Composer package. Left out, the owner stays the starter's.
 *
 * It rewrites every text file in theme/ except vendor/, node_modules/ and
 * .git/, starts a fresh CHANGELOG.md at 0.1.0, removes the starter's
 * .github/FUNDING.yml (its sponsor link is not the new project's), and
 * writes the site's design/design.json, which says no design has landed
 * yet.
 *
 * It also moves the starter's content blocks, its header and footer and its
 * patterns to theme/reference/, a folder WordPress, Blockstudio, PHPCS,
 * PHPStan and the theme zip leave out (it adds those exclusions). They are
 * worked examples of the theme's methods: a site reads them there and
 * writes its own. One used unchanged is named in design.json `reuse` with a
 * reason, and `studio design --apply` moves it back. The blocks every site
 * needs (archive introductions, post meta, search and so on) stay in
 * blockstudio/.
 *
 * Moved here from blockstudio-theme 0.14 (scripts/new-project.php).
 *
 * @package blockstudio-bench
 */

if ( 'cli' !== PHP_SAPI ) {
	exit;
}

$opts       = getopt( '', [ 'site:', 'name:', 'slug:', 'ns:', 'author:', 'author-uri:', 'repo:', 'dry-run' ] );
$name       = trim( (string) ( $opts['name'] ?? '' ) );
$slug       = trim( (string) ( $opts['slug'] ?? '' ) );
$ns         = trim( (string) ( $opts['ns'] ?? '' ) );
$author     = trim( (string) ( $opts['author'] ?? '' ) );
$author_uri = trim( (string) ( $opts['author-uri'] ?? '' ) );
$repo       = strtolower( trim( (string) ( $opts['repo'] ?? '' ) ) ); // Composer package names are lowercase; GitHub URLs ignore case.
$dry        = isset( $opts['dry-run'] );

if ( '' === $name || ! preg_match( '/^[a-z][a-z0-9-]*[a-z0-9]$/', $slug ) || ! preg_match( '/^[a-z][a-z0-9]*$/', $ns ) ) {
	fwrite( STDERR, "Usage: studio new-project --site=DIR --name=\"Acme\" --slug=acme-theme --ns=acme [--author=\"Acme Co.\"] [--author-uri=URL] [--repo=owner/name] [--dry-run]\n" );
	fwrite( STDERR, "--slug: lowercase, digits and dashes. --ns: lowercase letters and digits, no dash.\n" );
	exit( 2 );
}

// The name lands in a double-quoted shell argument in CI and in PHP and
// JSON strings; these characters would need escaping in one of them.
if ( preg_match( '/["$`\\\\]/', $name . $author ) ) {
	fwrite( STDERR, "--name and --author must not contain \", $, ` or a backslash.\n" );
	exit( 2 );
}

if ( '' !== $author_uri && ! preg_match( '#^https?://[^\s"]+$#', $author_uri ) ) {
	fwrite( STDERR, "--author-uri must be an http(s) URL.\n" );
	exit( 2 );
}

if ( '' !== $repo && ! preg_match( '#^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$#', $repo ) ) {
	fwrite( STDERR, "--repo must be owner/name.\n" );
	exit( 2 );
}

if ( 'starter' === $ns ) {
	fwrite( STDERR, "--ns must not be starter: that is the placeholder being replaced.\n" );
	exit( 2 );
}

$site   = rtrim( (string) ( $opts['site'] ?? getcwd() ), '/' );
$root   = "$site/theme";
$design = "$site/design";
if ( ! is_file( "$root/style.css" ) || ! is_file( "$root/theme.json" ) ) {
	fwrite( STDERR, "$root is not a theme. --site is the site's folder, which holds theme/.\n" );
	exit( 2 );
}

// The release this project starts from, read before the version is reset
// below. design.json keeps it as `origin`, so the design tool can say when
// the boilerplate's rules have moved on since (a sketch made to old rules
// fails the new ones only at the end).
$origin_version = preg_match( "/_VERSION',\s*'([^']+)'/", (string) file_get_contents( $root . '/functions.php' ), $origin_match ) ? $origin_match[1] : '';

// Longest and most specific first, so a later pair never rewrites an earlier result.
$repo  = '' !== $repo ? $repo : 'webmultipliers/' . $slug;
$pairs = [
	'webmultipliers/blockstudio-theme' => $repo,
	'Blockstudio Theme'                => $name,
	'blockstudio-theme'                => $slug,
];
// Whole-word only, but `_starter_source_hash` and `Starter/hero` count as words.
$words = [
	'/(?<![A-Za-z0-9])STARTER(?![A-Z])/' => strtoupper( $ns ),
	'/(?<![A-Za-z0-9])Starter(?![a-z])/' => ucfirst( $ns ),
	'/(?<![A-Za-z0-9])starter(?![a-z])/' => $ns,
];

$changed = 0;
$it      = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $root, FilesystemIterator::SKIP_DOTS ) );

foreach ( $it as $file ) {
	$rel = ltrim( str_replace( $root, '', $file->getPathname() ), '/' );

	if ( preg_match( '#^(\.git|vendor|node_modules)/|(^|/)_dist/|composer\.lock$|\.(woff2?|png|jpe?g|gif|webp|ico|zip)$#', $rel ) ) {
		continue;
	}

	$before = (string) file_get_contents( $file->getPathname() );
	// XML needs `&` and `<` escaped (a name like "Hearth & Vine" broke phpcs.xml.dist).
	$file_pairs = str_ends_with( $rel, '.xml' ) || str_ends_with( $rel, '.xml.dist' )
		? array_map( fn( $v ) => htmlspecialchars( $v, ENT_XML1 ), $pairs )
		: $pairs;
	$after      = preg_replace( array_keys( $words ), array_values( $words ), strtr( $before, $file_pairs ) );

	if ( null !== $after && $after !== $before ) {
		++$changed;
		echo ( $dry ? 'would change ' : 'changed ' ) . $rel . "\n";
		if ( ! $dry ) {
			file_put_contents( $file->getPathname(), $after );
		}
	}
}

// The starter's worked examples. lib.php lists the same
// blocks (REFERENCE, plus the component they render); tests/DesignTest.php
// fails when the two lists differ.
$reference = [ 'hero', 'section', 'features', 'cards', 'faq', 'cta', 'media', 'steps', 'quote', 'gallery', 'site-header', 'site-footer', 'placeholder', 'demo-art' ];
$moves     = [];
foreach ( $reference as $block ) {
	if ( is_dir( "$root/blockstudio/$block" ) ) {
		$moves[ "blockstudio/$block" ] = "reference/blockstudio/$block";
	}
}
foreach ( glob( "$root/bs-patterns/*", GLOB_ONLYDIR ) ?: [] as $dir ) {
	$moves[ 'bs-patterns/' . basename( $dir ) ] = 'reference/bs-patterns/' . basename( $dir );
}
foreach ( $moves as $from => $to ) {
	echo ( $dry ? 'would move ' : 'moved ' ) . "$from to $to\n";
	if ( ! $dry ) {
		@mkdir( dirname( "$root/$to" ), 0777, true );
		rename( "$root/$from", "$root/$to" );
	}
}
if ( ! $dry && $moves ) {
	file_put_contents(
		"$root/reference/README.md",
		"# Reference: the starter's blocks\n\nWorked examples of this theme's methods, kept out of the running theme:\nWordPress and Blockstudio do not load this folder, and it is not in the\nrelease zip.\n\n`docs/methods.md` walks through them. Read them for how a block is made (fields with defaults, layouts switched by\n`data-*` attributes, tokens from theme.json, markup that works without\nJavaScript). Then write this site's own blocks in `blockstudio/`, from the\nconcept in the site's `design/design.json`. Do not copy one and rename it: the check compares.\n\nTo use one exactly as it is, add it to `reuse` in `design/design.json` with the\nreason and run `studio design --apply`, which moves it back to\n`blockstudio/` with the components it renders. The header and the home\npage's opening are always the site's own.\n"
	);
	// Git does not keep an empty folder, and inc/setup.php points Blockstudio at this one.
	@mkdir( "$root/bs-patterns", 0777, true );
	file_put_contents( "$root/bs-patterns/.gitkeep", '' );
	// The stylebook page previewed every starter layout; a new project's
	// shows the tokens and core blocks, and the site adds its own blocks.
	$stylebook = (string) file_get_contents( "$root/pages/stylebook/index.php" );
	$core      = preg_match( '#^<section class="[a-z0-9]+-stylebook-core\b.*?^</section>\n#ms', $stylebook, $found ) ? "\n" . $found[0] : '';
	file_put_contents( "$root/pages/stylebook/index.php", "<bs:$ns-stylebook />\n$core" );
	// The sample pages were made of the blocks that just moved. The home page
	// stays until `studio design --apply` lays it out from the seed (it
	// tells a sample page by its sections); the About page goes, and the
	// design step writes the pages the seed names.
	foreach ( glob( "$root/pages/about/*" ) ?: [] as $file ) {
		unlink( $file );
	}
	is_dir( "$root/pages/about" ) && rmdir( "$root/pages/about" );
	// The sample pages' tests go with the sample pages.
	is_dir( "$root/tests" ) && file_put_contents(
		"$root/tests/demo.spec.js",
		"// This site's pages: one checkPage() per page it ships, plus a test for any\n// behaviour its content depends on (a disclosure that opens from a link to\n// its fragment, with and without JavaScript). tests/theme.spec.js stays as\n// it is.\nconst { test } = require( '@playwright/test' );\nconst { checkPage } = require( './helpers' );\n\nconst pages = [\n\t{ path: '/', name: 'home (front page)' },\n];\n\nfor ( const entry of pages ) {\n\ttest( `\${ entry.name }: \${ entry.path }`, async ( { page } ) => {\n\t\tawait checkPage( page, entry );\n\t} );\n}\n"
	);
}

// reference/ is read, never run or shipped: keep it out of PHPCS, PHPStan
// and the zip, as the theme does for its other development files.
if ( ! $dry && $moves ) {
	$add = static function ( string $file, string $after, string $line ) use ( $root ): void {
		$text = (string) @file_get_contents( "$root/$file" );
		if ( '' === $text || str_contains( $text, $line ) || ! str_contains( $text, $after ) ) {
			return;
		}
		file_put_contents( "$root/$file", preg_replace( '/' . preg_quote( $after, '/' ) . '/', $after . $line, $text, 1 ) );
	};
	$add( '.gitattributes', "/docs               export-ignore\n", "/reference          export-ignore\n" );
	$add( 'phpcs.xml.dist', "\t<exclude-pattern>/bs-patterns/*</exclude-pattern>\n", "\t<exclude-pattern>/reference/*</exclude-pattern>\n" );
	$add( 'blockstudio.json', "\t\t\t\"tests/**\",\n", "\t\t\t\"reference/**\",\n" );
}

// The starter's sponsor button belongs to the starter, not the new project.
$funding = $root . '/.github/FUNDING.yml';
if ( is_file( $funding ) ) {
	echo ( $dry ? 'would remove ' : 'removed ' ) . ".github/FUNDING.yml\n";
	if ( ! $dry ) {
		unlink( $funding );
	}
}

if ( ! $dry ) {
	file_put_contents(
		$root . '/CHANGELOG.md',
		"# Changelog\n\nEach version: what changed for the site and why, in plain words, and how it was checked.\n\n## 0.1.0\n\n- Started from webmultipliers/blockstudio-theme.\n"
	);

	// The fresh changelog starts at 0.1.0, so the other two places a version
	// lives start there too; scripts/check.php fails when they disagree.
	$style = (string) file_get_contents( $root . '/style.css' );
	$style = (string) preg_replace( '/^(\s*\*\s*Version:\s*).+$/m', '${1}0.1.0', $style, 1 );
	if ( '' !== $author ) {
		$style = (string) preg_replace( '/^(\s*\*\s*Author:\s*).+$/m', '${1}' . $author, $style, 1 );
	}
	if ( '' !== $author_uri ) {
		$style = (string) preg_replace( '/^(\s*\*\s*Author URI:\s*).+$/m', '${1}' . $author_uri, $style, 1 );
	}
	file_put_contents( $root . '/style.css', $style );
	$functions = (string) file_get_contents( $root . '/functions.php' );
	file_put_contents( $root . '/functions.php', (string) preg_replace( "/(_VERSION',\s*')[^']+'/", "\${1}0.1.0'", $functions, 1 ) );

	// The site's seed, outside the theme: `studio check` fails until the
	// design step has been taken.
	// It also names the home page as it stands now, by its hash: the one
	// file `studio design --apply` may replace, and only while it is
	// byte for byte this.
	$home_hash = is_file( $root . '/pages/home/index.php' ) ? hash( 'sha256', (string) file_get_contents( $root . '/pages/home/index.php' ) ) : '';
	@mkdir( $design, 0777, true );
	file_put_contents( $design . '/design.json', "{\n\t\"status\": \"new\",\n\t\"brief\": \"\",\n\t\"origin\": { \"repo\": \"webmultipliers/blockstudio-theme\", \"version\": \"$origin_version\" },\n\t\"scaffold\": { \"home\": \"$home_hash\" }\n}\n" );
}

// Say what the theme header now claims, so nothing is filled in silently.
$header = (string) file_get_contents( $root . '/style.css' );
$field  = fn( string $key ): string => preg_match( '/^\s*\*\s*' . preg_quote( $key, '/' ) . ':\s*(.+)$/m', $header, $m ) ? trim( $m[1] ) : '';
$kept   = fn( string $flag, string $value ): string => '' === $value ? "   (kept from the starter: pass --$flag to set it)" : '';

echo "\n$changed files " . ( $dry ? 'would change' : 'changed' ) . ".\n\n";
echo 'style.css ' . ( $dry ? 'would say' : 'now says' ) . ":\n";
if ( $dry ) {
	echo "  Theme Name: $name\n  Theme URI:  https://github.com/$repo" . $kept( 'repo', (string) ( $opts['repo'] ?? '' ) ) . "\n";
	echo '  Author:     ' . ( '' !== $author ? $author : $field( 'Author' ) ) . $kept( 'author', $author ) . "\n";
	echo '  Author URI: ' . ( '' !== $author_uri ? $author_uri : $field( 'Author URI' ) ) . $kept( 'author-uri', $author_uri ) . "\n";
} else {
	echo '  Theme Name: ' . $field( 'Theme Name' ) . "\n";
	echo '  Theme URI:  ' . $field( 'Theme URI' ) . $kept( 'repo', (string) ( $opts['repo'] ?? '' ) ) . "\n";
	echo '  Author:     ' . $field( 'Author' ) . $kept( 'author', $author ) . "\n";
	echo '  Author URI: ' . $field( 'Author URI' ) . $kept( 'author-uri', $author_uri ) . "\n";
}
echo "  Description: still the starter's\n";
echo "\nLeft to do by hand:\n";
echo "- Take the design step (Bench's playbook): one proposal from the design the owner picked in Bench, with its sketch (studio design --answers=FILE --sketch=<id>), then studio design --answers=FILE once they say yes. studio check fails until then.\n";
echo "- Design the blocks the seed names (--apply writes a stub for each). The starter's blocks are in theme/reference/ to read, not to place.\n";
echo "- Replace screenshot.png, the pages in pages/, the links in inc/nav.php, and add a checkPage() to tests/demo.spec.js for each page you ship. Keep tests/theme.spec.js.\n";
