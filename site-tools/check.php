<?php
/**
 * `studio check`'s design half: a Bench site's theme against its seed
 * (design/design.json). The theme's own rules are its scripts/check.php,
 * which `studio check` runs first; this holds only what a designed site
 * owes its design: the seed itself, where its inputs came from and their
 * credits, the deploy's title and the contact in the theme's files, every
 * token name the blocks read, the parts and home page against the seed,
 * the rules for a site of its own (lib.php, site_problems()), no reference
 * block copied and renamed, the distance from the boilerplate
 * (baseline.json), no `[design: ...]` stub or `[write: ...]`
 * placeholder left, and no copy standing in for a fact the owner has not
 * given ("Date coming soon").
 *
 *     php check.php [--site=DIR]
 *
 * Moved here from blockstudio-theme 0.14 (scripts/check.php, check 16).
 *
 * @package blockstudio-bench
 */

if ( 'cli' !== PHP_SAPI ) {
	exit;
}

require __DIR__ . '/paths.php';
require __DIR__ . '/tokens.php';
require __DIR__ . '/lib.php';

$opts = getopt( '', [ 'site:' ] );
[ 'site' => $site, 'theme' => $root, 'design' => $dir, 'ns' => $ns ] = Bench\Paths\resolve( isset( $opts['site'] ) ? (string) $opts['site'] : '' );

$errors = [];
$fail   = static function ( string $file, string $message ) use ( &$errors, $site ): void {
	$errors[] = ltrim( str_replace( $site, '', $file ), '/' ) . ': ' . $message;
};
$json   = static function ( string $path ) {
	return json_decode( (string) file_get_contents( $path ), true );
};
/**
 * Files under the theme matching a regex on the relative path, minus
 * dependencies and build output.
 *
 * @return list<string>
 */
$files = static function ( string $pattern ) use ( $root ): array {
	$out = [];
	$it  = new RecursiveIteratorIterator( new RecursiveDirectoryIterator( $root, FilesystemIterator::SKIP_DOTS ) );
	foreach ( $it as $file ) {
		$rel = ltrim( str_replace( $root, '', $file->getPathname() ), '/' );
		if ( preg_match( '#(^|/)(\.git|vendor|node_modules|_dist|cache|test-results|playwright-report|reference)/#', $rel ) ) {
			continue;
		}
		if ( preg_match( $pattern, $rel ) ) {
			$out[] = $file->getPathname();
		}
	}
	sort( $out );
	return $out;
};
$theme = Bench\Tokens\read( "$root/theme.json" );

$seed_file = "$dir/design.json";
if ( ! is_file( $seed_file ) ) {
	$fail( $seed_file, 'missing. Every theme has a design seed: `studio new-project` writes it when Bench makes the site.' );
} else {
	$seed       = (array) $json( $seed_file );

	$problems = Bench\Design\problems( $seed );
	foreach ( $problems as $problem ) {
		$fail( $seed_file, $problem );
	}

	// Where the design's inputs came from (design/lineage.json, written by
	// the design studio, Blockstudio Bench, when the owner picks): references never ship, and
	// whatever does ship is credited on pages/credits.
	if ( is_file( "$dir/lineage.json" ) ) {
		foreach ( Bench\Design\lineage_problems( (array) $json( "$dir/lineage.json" ), is_dir( "$root/pages/credits" ) ) as $problem ) {
			$fail( "$dir/lineage.json", $problem );
		}
	}

	if ( ! $problems ) {
		$set = 'set' === Bench\Design\str( $seed, 'status' );

		// The deploy reads the site's title from a file the release zip
		// carries; design.json is not in the zip.
		if ( $set ) {
			$deploy = is_file( "$root/scripts/deploy.json" ) ? (array) $json( "$root/scripts/deploy.json" ) : [];
			if ( ( $deploy['site_title'] ?? null ) !== Bench\Design\str( $seed, 'site.name' ) ) {
				$fail( "$root/scripts/deploy.json", 'does not carry design.json\'s site.name as "site_title", so a deploy would not set the site\'s title. Run `studio design --apply`.' );
			}

			// How people get in touch lives in one file the blocks read
			// (the theme's Site\contact()), not typed into each block that shows it.
			$site_json = is_file( "$root/site.json" ) ? (array) $json( "$root/site.json" ) : [];
			if ( ( $site_json['contact'] ?? null ) !== Bench\Design\site_contact( $seed ) ) {
				$fail( "$root/site.json", 'does not carry design.json\'s site.contact, which the blocks read through the theme\'s Site\\contact(). Run `studio design --apply`.' );
			}
			$contact_sources = [];
			foreach ( array_merge( glob( "$root/blockstudio/*/block.json" ) ?: [], glob( "$root/blockstudio/*/index.php" ) ?: [], glob( "$root/parts/*/index.php" ) ?: [] ) as $contact_file ) {
				$contact_sources[ $contact_file ] = (string) file_get_contents( $contact_file );
			}
			foreach ( Bench\Design\typed_contact( $seed, $contact_sources ) as $contact_file ) {
				$fail( $contact_file, 'types the site\'s contact (' . Bench\Design\str( $seed, 'site.contact.value' ) . '). Print it with \\' . ucfirst( $ns ) . '\\Site\\contact() instead, so it changes in one place: site.json, written from design.json by `studio design --apply`.' );
			}
		}

		// theme.json holds every name the blocks read. The values are the
		// site's; an adopted theme keeps the tokens it came with.
		foreach ( 'adopted' === Bench\Design\str( $seed, 'status' ) ? [] : Bench\Design\token_problems( $theme, $root ) as $problem ) {
			$fail( "$root/theme.json", $problem );
		}

		// The header and footer: the boilerplate's blocks with the seed's layout,
		// or, on a designed site, the blocks the seed names (below).
		foreach ( $set ? [] : [ 'header' => [ 'site-header', 'bar' ], 'footer' => [ 'site-footer', 'compact' ] ] as $part => [ $block, $default ] ) {
			$part_file = "$root/parts/$part/index.php";
			$have      = Bench\Design\part_layout( (string) @file_get_contents( $part_file ), "bs:$ns-$block", $default );
			$want      = Bench\Design\str( $seed, "$part.layout", $default );
			if ( $have !== $want ) {
				$fail( $part_file, "layout is \"$have\" but design.json chose \"$want\". Change one of them; `studio design --apply` writes the seed's." );
			}
		}

		// The home page tells the seed's story: the same sections, in order,
		// each identified by the theme block that does its job.
		$home_file = "$root/pages/home/index.php";
		$sections  = Bench\Design\sections( (string) @file_get_contents( $home_file ), $ns, "$root/bs-patterns" );
		$home      = Bench\Design\story( (string) @file_get_contents( $home_file ), $ns, "$root/bs-patterns" );
		$entries   = (array) Bench\Design\get( $seed, 'home.entries' );
		$have      = array_map( static fn ( array $e ): string => $e['block'], $home );
		$want      = array_map( static fn ( $e ): string => Bench\Design\str( (array) $e, 'block' ), $entries );
		if ( $have !== $want ) {
			$fail( $home_file, 'sections are [' . implode( ', ', $have ) . '] but design.json home.entries are [' . implode( ', ', $want ) . ']. Make the page tell the story the seed records, or change the seed.' );
		} else {
			foreach ( $entries as $i => $entry ) {
				$layout = Bench\Design\str( (array) $entry, 'layout' );
				if ( '' !== $layout && $home[ $i ]['layout'] !== $layout ) {
					$fail( $home_file, 'section ' . ( $i + 1 ) . ' (' . $want[ $i ] . ") has layout \"{$home[ $i ]['layout']}\" but design.json says \"$layout\"." );
				}
			}
		}

		if ( $set ) {
			// A site is its own: its header, its opening and most of its home
			// page are blocks written for it, a reference block used unchanged
			// has a reason, each concept move is where it says, and each page
			// has a section of the site's or says why it is plain.
			// Bench\Design\site_problems() holds the rules; lessons.md
			// has the three builds that passed every check as the boilerplate
			// in new colours.
			$page_blocks = [];
			foreach ( glob( "$root/pages/*", GLOB_ONLYDIR ) ?: [] as $page_dir ) {
				$page_source                         = (string) @file_get_contents( is_file( "$page_dir/index.php" ) ? "$page_dir/index.php" : "$page_dir/index.md" );
				$page_blocks[ basename( $page_dir ) ] = Bench\Design\placed( $page_source, $ns, "$root/bs-patterns" );
			}
			$header_block = Bench\Design\str( $seed, 'header.block' );
			$site         = [
				'blocks'        => array_map( 'basename', glob( "$root/blockstudio/*", GLOB_ONLYDIR ) ?: [] ),
				'home'          => $sections,
				'header'        => Bench\Design\placed( (string) @file_get_contents( "$root/parts/header/index.php" ), $ns ),
				'footer'        => Bench\Design\placed( (string) @file_get_contents( "$root/parts/footer/index.php" ), $ns ),
				'pages'         => $page_blocks,
				'header_source' => (string) @file_get_contents( "$root/blockstudio/$header_block/index.php" ),
				'jobs'          => array_map( static fn ( $entry ): string => Bench\Design\str( (array) $entry, 'job' ), (array) $json( __DIR__ . '/reference.json' ) ),
			];
			foreach ( Bench\Design\site_problems( $seed, $site ) as $problem ) {
				$fail( $seed_file, $problem );
			}

			// A reference block copied and renamed is not a block of the site's.
			// Narrow on purpose: see Bench\Design\copy_of().
			$references = [];
			foreach ( [ "$root/reference/blockstudio", "$root/blockstudio" ] as $reference_dir ) {
				foreach ( Bench\Design\REFERENCE as $reference_block ) {
					if ( ! isset( $references[ $reference_block ] ) && is_file( "$reference_dir/$reference_block/index.php" ) ) {
						$references[ $reference_block ] = (string) file_get_contents( "$reference_dir/$reference_block/index.php" );
					}
				}
			}
			foreach ( $site['blocks'] as $site_block ) {
				if ( in_array( $site_block, Bench\Design\REFERENCE, true ) || in_array( $site_block, Bench\Design\STRUCTURAL, true ) || ! is_file( "$root/blockstudio/$site_block/index.php" ) ) {
					continue;
				}
				$copied = Bench\Design\copy_of( (string) file_get_contents( "$root/blockstudio/$site_block/index.php" ), $references );
				if ( '' !== $copied ) {
					$fail( "$root/blockstudio/$site_block/index.php", "has the markup of the boilerplate's $copied: the same elements in the same order, with the same classes. Design the block from this site's concept, or name $copied in design.json `reuse` with the reason and place it as it is." );
				}
			}

			// Far enough from the boilerplate: two of palette, type and home.
			$baseline_file = __DIR__ . '/baseline.json';
			$baseline      = is_file( $baseline_file ) ? (array) $json( $baseline_file ) : [];
			if ( [] === $baseline ) {
				$fail( $baseline_file, 'missing: it is the boilerplate this site is measured against. Restore it from the boilerplate repository.' );
			} else {
				$axes = Bench\Design\differs( Bench\Design\fingerprint( $theme, $home ), $baseline );
				$same = array_keys( array_filter( $axes, static fn ( bool $d ): bool => ! $d ) );
				if ( count( $same ) > 1 ) {
					$fail( $seed_file, 'the site is still the boilerplate on ' . implode( ' and ', $same ) . '. At least two of palette, type and home composition must differ from Bench\'s site-tools/baseline.json (see the playbook, "How different is different").' );
				}
			}
		}
	}
}

// A block `studio design` stubbed and nobody has designed yet.
foreach ( $files( '#^blockstudio/[^/]+/index\.php$#' ) as $path ) {
	if ( str_contains( (string) file_get_contents( $path ), '[design:' ) ) {
		$fail( $path, 'is still the stub from `studio design`. Design the block for this site, from the concept in design.json.' );
	}
}

// Scaffolded copy left in a page.
foreach ( $files( '#^pages/.+\.(php|html|md)$#' ) as $path ) {
	if ( str_contains( (string) file_get_contents( $path ), '[write:' ) ) {
		$fail( $path, 'still has [write: ...] placeholders from `studio design`. Write the copy, or remove the section.' );
	}
}

// A number written in a page (`columns="2"`) is stored by Blockstudio as a JSON
// number, and the boilerplate's Blocks\text() up to v0.15.1 reads only
// strings, so the block sees an empty field and silently falls back to its
// default. Until the theme's text() reads numbers, a numeric page attribute
// is a bug.
$blocks_helpers = (string) @file_get_contents( "$root/inc/blocks.php" );
if ( preg_match( '/function\s+text\s*\(.*?\n}/s', $blocks_helpers, $text_fn ) && ! str_contains( $text_fn[0], 'is_int' ) ) {
	foreach ( $files( '#^(pages|parts)/.+\.(php|html)$#' ) as $path ) {
		if ( preg_match_all( '/<bs:' . preg_quote( $ns, '/' ) . '-([a-z0-9-]+)\b[^>]*?\s([a-zA-Z]+)="(-?\d+(?:\.\d+)?)"/', (string) file_get_contents( $path ), $numeric, PREG_SET_ORDER ) ) {
			foreach ( $numeric as [ , $block_name, $attr, $value ] ) {
				$fail( $path, "passes $attr=\"$value\" to $block_name: Blockstudio stores it as a number, and this theme's Blocks\\text() in inc/blocks.php reads only strings, so the block gets an empty $attr. Make text() return (string) \$value for an int or float." );
			}
		}
	}
}

// Copy standing in for a fact the owner has not given ("Date coming soon",
// "TBA"). The site's words: its pages, parts and its own blocks' templates
// and field defaults. The stylebook is the owner's sample sheet and is left out.
$stand_in_files = array_merge(
	$files( '#^pages/(?!stylebook/).+\.(php|html|md)$#' ),
	$files( '#^parts/[^/]+/index\.php$#' ),
	array_filter(
		$files( '#^blockstudio/[^/]+/(index\.php|block\.json)$#' ),
		static fn ( string $path ): bool => ! in_array( basename( dirname( $path ) ), Bench\Design\STRUCTURAL, true )
	)
);
foreach ( $stand_in_files as $path ) {
	$stand_ins = Bench\Design\stand_ins( (string) file_get_contents( $path ) );
	if ( $stand_ins ) {
		$fail( $path, 'stands in for a fact the owner has not given ("' . implode( '", "', $stand_ins ) . '"). Ask the owner for it (the playbook, "Facts before the build"); until they give it, leave it out of the site rather than say it is missing. A page whose point is that fact is not built yet.' );
	}
}

if ( $errors ) {
	fwrite( STDERR, implode( "\n", $errors ) . "\n\n" . count( $errors ) . " design problem(s).\n" );
	exit( 1 );
}

echo "Design checks passed.\n";
