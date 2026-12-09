# Choose two

Work only in this folder. Read nothing outside it and ask for nothing else.

Read `site.md` and `brief.md`. The pictures here are first screens proposed for that site, each as `<id>-desktop.png` and `<id>-phone.png`. You are told nothing else about them. `control` is the page anyone would have made; it is here to be measured against, and cannot be chosen.

Judge by what the pictures show, in this order:

1. Group the candidates by how the first screen is laid out: where the headline sits, what the image is and how much room it takes, how colour is used, how large the type is.
2. Cut any candidate that could be mistaken for `control` at a glance.
3. Cut any candidate that is different but weak: hard to read, confused about what matters, or careless. Say what is weak.
4. Of those left, choose the two that are furthest apart on at least two of: headline position, use of colour, type scale, what the image is made of. Both must serve the brief.

Write `verdict.json`: `{"candidates": [{"id": "t1", "group": "a few words naming its layout group", "verdict": "kept", "reason": "one sentence"}], "picked": ["two ids"], "apart": "what each of the two does that the other does not"}`. `verdict` is `kept` or `cut`. If fewer than two are worth choosing, pick fewer and say so in `apart`: another round will be drawn.
