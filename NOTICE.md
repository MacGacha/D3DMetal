# Source provenance

The initial sidecar source, binary layout and build scripts were extracted from the Wine runtime source at [`dbc-hbin/wine-yaagl-d3dmetal`](https://github.com/dbc-hbin/wine-yaagl-d3dmetal), based on commit `a05983676741c558ac46937a29a93e02b38de8c7`. The per-process display-routing workaround was developed afterward for MacGacha issue #219.

Copyright and license notices in the source files and `COPYING.LIB` remain in force. AMD FidelityFX interface headers retain their own notices and MIT terms.

The earlier full graphics release recipe used the separately published `wine-11.20-gptk4.0b3-1` runtime archive in that source repository, SHA-256 `a1a6f1dab9bb373091f4b7756505b706e29c9c72e805c011d8107192574920aa`. Its Apple framework was already modified, so this recipe was withdrawn before publication. The split package recipe retains the pinned runtime's Wine graphics modules, replaces its framework with the unchanged framework from Apple's GPTK 4.0 beta 3 distribution, and distributes the sidecar patch separately. MacGacha requires explicit license acceptance and applies the patch locally. Apple's license applies separately to the framework.

The v0.1.2 packaging step also rewrites the pinned Wine launcher script's runtime marker and environment names for MacGacha and moves its bundled Steam support directory. The original source archive and attribution above remain pinned for traceability.
