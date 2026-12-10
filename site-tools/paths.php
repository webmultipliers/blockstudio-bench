<?php
/**
 * Where a site's folders are, for the site tools.
 *
 * A site Bench made is `<site>/theme/` (the WordPress theme) beside
 * `<site>/design/` (design.json, the pick, lineage.json, the sketches).
 * Nothing about the design lives in the theme. The tools find the site
 * from --site=DIR, else from the folder they were typed in: the site's
 * own folder, or its theme/.
 *
 * @package blockstudio-bench
 */

namespace Bench\Paths;

if ( 'cli' !== PHP_SAPI ) {
	return;
}

/** A folder that holds a theme: style.css and theme.json. */
function is_theme( string $dir ): bool {
	return is_file( "$dir/style.css" ) && is_file( "$dir/theme.json" );
}

/**
 * The site's theme and design folders, and the theme's block namespace.
 *
 * @param string $site --site, or '' to start from the working folder.
 * @return array{site: string, theme: string, design: string, ns: string}
 */
function resolve( string $site = '' ): array {
	$from = '' !== $site ? $site : (string) getcwd();
	$from = rtrim( (string) ( realpath( $from ) ?: $from ), '/' );
	if ( is_theme( "$from/theme" ) ) {
		$root = $from;
	} elseif ( is_theme( $from ) ) {
		$root = dirname( $from );
	} else {
		fwrite( STDERR, "No site here: $from has no theme/ folder and is not a theme. Run this in a site's folder, or pass --site=DIR.\n" );
		exit( 1 );
	}
	return [
		'site'   => $root,
		'theme'  => "$root/theme",
		'design' => "$root/design",
		'ns'     => namespace_of( "$root/theme" ),
	];
}

/** The block namespace a theme was renamed to: `define( 'X_NS', 'x' )` in functions.php. */
function namespace_of( string $theme ): string {
	$functions = (string) @file_get_contents( "$theme/functions.php" );
	return preg_match( "/define\(\s*'[A-Z0-9_]+_NS',\s*'([a-z][a-z0-9-]*)'\s*\)/", $functions, $m ) ? $m[1] : 'starter';
}

/** The path from one folder to another, for a link written in a file in $from. */
function relative( string $from, string $to ): string {
	$a = array_values( array_filter( explode( '/', $from ), 'strlen' ) );
	$b = array_values( array_filter( explode( '/', $to ), 'strlen' ) );
	while ( $a && $b && $a[0] === $b[0] ) {
		array_shift( $a );
		array_shift( $b );
	}
	return implode( '/', array_merge( array_fill( 0, count( $a ), '..' ), $b ) );
}
