# Source provenance

The initial sidecar source, binary layout and build scripts were extracted from the Wine runtime source at [`dbc-hbin/wine-yaagl-d3dmetal`](https://github.com/dbc-hbin/wine-yaagl-d3dmetal), based on commit `a05983676741c558ac46937a29a93e02b38de8c7`. The per-process display-routing workaround was developed afterward for MacGacha issue #219.

Copyright and license notices in the source files and `COPYING.LIB` remain in force. AMD FidelityFX interface headers retain their own notices and MIT terms.

The full graphics release starts from the separately published `wine-11.20-gptk4.0b3-1` runtime archive in that source repository, SHA-256 `a1a6f1dab9bb373091f4b7756505b706e29c9c72e805c011d8107192574920aa`. Its Apple framework was already modified in that input. The release replaces the sidecar library and re-signs the containing framework; the Apple binary patch payload is otherwise unchanged. The release includes the Apple GPTK license and requires explicit acceptance by the installer. Apple's license applies separately to the framework.
