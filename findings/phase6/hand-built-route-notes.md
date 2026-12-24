# Candidate 1835 checker diagnostic — not an as-built route

`hand-built-route.json` is router-generated candidate 1835. The filename is retained because the direct checker script and an existing regression test use it, but its metadata and this note explicitly identify it as a candidate diagnostic. It is not a reconstruction of Thomas’s installation and must not be used to infer installed pipe positions.

The shared dry-fit photograph is an unscaled top-down view of a loose assembly. It does not identify every fixture branch or give fitting centers, elevations, slopes, exact pipe sizes, or the connection to the fixed main. The missing dimensions and labels are listed in `README.md`. No geometry for the installation has been borrowed from candidate 1835.

Run the checker against this generated candidate with:

```sh
npx vite-node scripts/check-lane3-network.mts findings/phase6/hand-built-route.json findings/phase6/hand-built-route
```

That report describes only the candidate network. It is rejected with 37 violations, 6 review findings, and 0 unsupported rules. It does not establish that the photographed installation has those defects, and it is not a route acceptance result.
