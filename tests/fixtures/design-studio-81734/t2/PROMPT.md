# Design a first screen

Work only in this folder. Read nothing outside it and ask for nothing else.

Read `site.md` (the site's brief), `brief.md` (the seven things a design cannot break, and what is open), `roll.json` and, if there is a `refs` folder, every picture in it with `refs.json` beside it.

`roll.json` holds three constraints drawn at random for you alone. They are not a style; they are a starting position you did not choose.

- `headline`: The cell of a 3 by 3 grid laid over the first screen that the headline starts in, as [column, row]; [0, 0] is the top left.
- `field`: The share of the first screen, from 0 to 1, that is a solid field of colour other than the page's ground.
- `type_ratio`: The largest type on the first screen divided by the running text, at desktop width.

At least two of the three must be plain to see on the first screen. You may break one, if keeping it would harm the site.

The references are material, each with what to take and what to leave: a colour relationship, a pairing of type, a grid, a way of handling a picture. None is a layout to reproduce or an image to reuse.

Write `thumb.html`: one free-standing HTML file with its own CSS inside it, showing the first screen of the home page as a visitor would meet it, at desktop width and at phone width. Use the real name, headline and words from `site.md`; write no placeholder text. Put `data-action` on the one link or button that is the main action. Load fonts by URL from where they are published. If the site is to have a dark mode, also write `thumb-dark.html`.

Then write `notes.json`: `{"idea": "the design's one organising idea, in a sentence", "kept": {"headline": true, "field": true, "type_ratio": true}, "broke": "which constraint you broke, what you built instead and why, or an empty string", "refs": ["the id of each reference you drew on"], "fonts": ["each family and where it is published"]}`.
