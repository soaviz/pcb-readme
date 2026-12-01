# Community gallery: listing a board by pull request

The landing page shows six open hardware boards chosen by the maintainer. Below them is a second list:
boards whose **owners asked** for them to be shown. That list is one JSON file in this repository,
`gallery/community.json`, and it changes only by pull request. There is no upload form and no server.

The list is empty today. Nothing is shown on the page until an owner adds a board.

## What a listing is, and is not

| It is | It is not |
| --- | --- |
| A link to a `.kicad_pcb` file in your public GitHub repository | A copy of your file. Each visitor's browser fetches it from your repository |
| Your statement of the licence | A licence check by this project |
| Consent to be listed, given by you in a pull request | Consent for AI training. That is never part of a listing and is not collected |
| Removable at any time by a pull request or an issue | Permanent |

## Add your board

1. Edit `gallery/community.json` and add one entry to `boards`:

```json
{
  "id": "my-board",
  "title": "My Board",
  "owner": "Your name or organisation",
  "repository": "https://github.com/you/my-board",
  "board": "https://github.com/you/my-board/blob/main/hardware/my-board.kicad_pcb",
  "license": { "name": "CERN-OHL-P v2", "url": "https://github.com/you/my-board/blob/main/LICENSE" },
  "consent": { "public_listing": true, "declared_by": "your-github-user" },
  "added": "2026-12-01",
  "note": "One line about the board, at most 140 characters"
}
```

2. Run `node scripts/validate-gallery.js`.
3. Open a pull request with the gallery template: add `?template=gallery.md` to the pull request address,
   and tick the consent boxes.

## What is checked

Automatically, on every pull request:

- the shape of the entry, a unique id, and that the board file is in the listed repository
- that a licence name is given
- that `consent.public_listing` is `true` and `consent.ai_training`, if present, is `not_requested`

By a person, before merging:

- that the pull request comes from an account that owns the repository, or links to the owner's permission
- that the file opens in pcb-readme
- that the licence named in the entry is the one the repository states

Ownership cannot be proven by a script. A listing that turns out to be made without the owner's
permission is removed.

## Records

The pull request is the record of consent: who asked, when, and for which file. Removing a listing removes
the entry. The history of the repository keeps the fact that it was once listed, as git does for any file.
