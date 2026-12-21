# Examples

Files in this folder appear in the planner's Examples list. Each one is identified as `examples/<file>.json`.

Add another job by dropping a `*.json` file in this folder. The file name is lowercase letters, numbers, and dashes, such as `examples/hall-bath.json`. The app bundles every matching file on its own, so the list does not need a code change. This folder is the place for later examples. The two files here only prove the list can load a job.

## Format

A file is a job input object. Fields you leave out fall back to a new job. `name` is what the form shows after a load.

```json
{
  "name": "Example new job",
  "wallLength": "12",
  "fixtures": [
    {
      "id": "fixture-1",
      "kind": "lavatory",
      "x": "4",
      "y": "2",
      "z": "2'7\"",
      "open": true
    }
  ]
}
```

Lengths are the same text the form accepts (`12`, `3'6"`, `2'7"`). Fixture `kind` is one of `lavatory`, `water-closet`, `clothes-washer`, `bathtub`, `kitchen-sink`, `shower`, `floor-drain`.

Two other shapes also load:

- A planner export, the document **Export JSON** writes: `version`, `mode`, `autosaveSeconds`, `job`, and `project`.
- A wrapper `{ "job": { ... } }` with no `version`. The inner object is the job.

Saving from the Examples box does not write a file here. That copy stays in this browser at the localStorage key `examples/<name>.json`. When a saved copy and a file share a name, Load example opens the saved copy.
