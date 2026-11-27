/* @ts-self-types="./pinewasm.d.ts" */

/**
 * Host-side backing for an AOT module's remaining import: for programs with
 * `host.vm` sites, the VM host executing heap/string/effect/request
 * opcodes on the interpreter's own state. One instance per run; the loader's
 * import glue calls `vm` and drains the event streams after.
 *
 * The ta engine is no longer here. It used to back a `host.ta` import; a
 * native artifact now links `pinewasm_ta` — the same crate the
 * interpreter runs — so the results stay bit-identical without that host
 * import.
 */
export class AotHost {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        AotHostFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_aothost_free(ptr, 0);
    }
    /**
     * Why a `vm` status 6 was returned (the request must rerun on the
     * PineWASM interpreter); null when none.
     * @returns {string | null}
     */
    abiMismatch() {
        const ret = wasm.aothost_abiMismatch(this.__wbg_ptr);
        return ret;
    }
    /**
     * The recorded alert stream (drained; call once after `run`).
     * @returns {ReadonlyArray<AlertEvent>}
     */
    drainAlerts() {
        const ret = wasm.aothost_drainAlerts(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The final live drawings, serialized exactly as `runProgram` returns
     * them (call once after `run`).
     * @returns {Drawings | null}
     */
    drainDrawings() {
        const ret = wasm.aothost_drainDrawings(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The recorded `log.*` stream (drained; call once after `run`).
     * @returns {ReadonlyArray<LogEntry>}
     */
    drainLogs() {
        const ret = wasm.aothost_drainLogs(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The strategy results of a `hostBroker` module, serialized exactly as
     * `runProgram` returns them in `strategy`; null for a module without a
     * broker, or for a run that stopped before its first bar (status 8 or
     * 12), as `runProgram` reports none for it. `status` is what `run`
     * returned and `barsExecuted` the number of bars it completed: all of
     * them, or the bar a runtime error stopped on. Call once after `run`
     * and before `drainAlerts`, which then carries the order-fill alerts
     * too. Throws the reason this request must rerun on the PineWASM
     * interpreter instead (a strategy setting or bar data the native
     * broker path does not reproduce).
     * @param {number} status
     * @param {number} bars_executed
     * @returns {StrategyOutcome | null}
     */
    drainStrategy(status, bars_executed) {
        const ret = wasm.aothost_drainStrategy(this.__wbg_ptr, status, bars_executed);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Build from the program (its `ta_states` table), the run's market
     * data, the normalized run options, and the effective bar count
     * (without `bars`, the run's `maxBars` over the feed, as the
     * interpreter runs it). The options/bars arguments arrived with the
     * `host.vm` tier; older callers passing only (program, marketData)
     * still get a ta/pure host.
     * @param {Program} program
     * @param {MarketData} market_data
     * @param {RunOptions | null} [run_options]
     * @param {number | null} [bars]
     */
    constructor(program, market_data, run_options, bars) {
        const ret = wasm.aothost_new(program, market_data, run_options, isLikeNone(bars) ? Number.MAX_SAFE_INTEGER : (bars) >>> 0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        AotHostFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Evaluate a pure numeric function by PineWASM numeric-kernel id.
     *
     * Native artifacts no longer call this — they link the same
     * implementation instead — but it stays on the host object because the
     * interpreter-hosted tier and internal consistency checks both still
     * want a way to ask the engine for one value.
     * @param {number} func_id
     * @param {number} a
     * @param {number} b
     * @returns {number}
     */
    pure(func_id, a, b) {
        const ret = wasm.aothost_pure(this.__wbg_ptr, func_id, a, b);
        return ret;
    }
    /**
     * Re-arm this host for a fresh run over the same program, market data,
     * and options. Reset reuses the already-deserialized program, market
     * data, and options instead of reconstructing the host.
     */
    reset() {
        wasm.aothost_reset(this.__wbg_ptr);
    }
    /**
     * Convert native fixed style cells through the engine's decoder and
     * snapshot conversion, including dynamic string handles.
     * @param {BigInt64Array} cells
     * @param {number} visible_bars
     * @returns {NativeDisplayStyles}
     */
    resolveDisplayStyles(cells, visible_bars) {
        const ptr0 = passArray64ToWasm0(cells, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.aothost_resolveDisplayStyles(this.__wbg_ptr, ptr0, len0, visible_bars);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The structured runtime error behind a `vm` status 5, as the wire
     * `RuntimeError` shape; null when none is pending.
     * @returns {RuntimeError | null}
     */
    takeError() {
        const ret = wasm.aothost_takeError(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Execute `host.vm` site `site` on `bar`. `cells[0]` carries the
     * remaining budget in/out; `cells[1..]` the operands and result.
     * Returns 0 (ok), 5 (structured host error — read `takeError`), or
     * 6 (ABI mismatch — rerun the request on the interpreter).
     * @param {number} site
     * @param {number} bar
     * @param {BigInt64Array} cells
     * @returns {number}
     */
    vm(site, bar, cells) {
        var ptr0 = passArray64ToWasm0(cells, wasm.__wbindgen_malloc);
        var len0 = WASM_VECTOR_LEN;
        const ret = wasm.aothost_vm(this.__wbg_ptr, site, bar, ptr0, len0, cells);
        return ret;
    }
}
if (Symbol.dispose) AotHost.prototype[Symbol.dispose] = AotHost.prototype.free;

/**
 * Immutable compiler-authored CSIL retained in its originating Wasm instance.
 * Inspect small declarations through the getters, or explicitly serialize the
 * entire program with `exportProgram()`. Handles cannot cross workers or Wasm
 * instances. Free them on eviction; prepared VMs own independent code.
 */
export class CompiledProgram {
    static __wrap(ptr) {
        const obj = Object.create(CompiledProgram.prototype);
        obj.__wbg_ptr = ptr;
        CompiledProgramFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        CompiledProgramFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_compiledprogram_free(ptr, 0);
    }
    /**
     * Emit the native chart module from the exact retained compiler output.
     * No instruction program is serialized through JavaScript and re-imported.
     * @returns {CsawCompileResult}
     */
    compileChartWasm() {
        const ret = wasm.compiledprogram_compileChartWasm(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Use the same standalone planner, validation, emission and byte audit
     * as `compileStandaloneWasmProgram`, borrowing the retained CSIL.
     * @param {StandaloneWasmOptions} options
     * @returns {StandaloneWasmCompileResult}
     */
    compileStandaloneWasm(options) {
        const ret = wasm.compiledprogram_compileStandaloneWasm(this.__wbg_ptr, options);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Export the full versioned program only when inspection or transport
     * requires it. Mutating this copy never changes the retained program.
     * @returns {Program}
     */
    exportProgram() {
        const ret = wasm.compiledprogram_exportProgram(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {ReadonlyArray<CsilFill>}
     */
    get fills() {
        const ret = wasm.compiledprogram_fills(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {ReadonlyArray<InputDeclaration>}
     */
    get inputs() {
        const ret = wasm.compiledprogram_inputs(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {ProgramMetadata}
     */
    get metadata() {
        const ret = wasm.compiledprogram_metadata(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {ReadonlyArray<CsilPlot>}
     */
    get plots() {
        const ret = wasm.compiledprogram_plots(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Keep the ordinary prepared-VM validator and fresh-state run contract.
     * The clone is within Rust; no instruction crosses the JS boundary.
     * @returns {PreparedProgram}
     */
    prepareVm() {
        const ret = wasm.compiledprogram_prepareVm(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return PreparedProgram.__wrap(ret[0]);
    }
    /**
     * @returns {ReadonlyArray<CsilPlot>}
     */
    get visuals() {
        const ret = wasm.compiledprogram_visuals(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) CompiledProgram.prototype[Symbol.dispose] = CompiledProgram.prototype.free;

/**
 * Worker-owned persistent VM session. The generated JS class has a
 * `free()` method; hosts must call it when a script closes or a bounded
 * worker cache evicts the session.
 */
export class IncrementalSession {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        IncrementalSessionFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_incrementalsession_free(ptr, 0);
    }
    /**
     * Advance with an ordered array of realtime tick snapshots.
     * @param {ReadonlyArray<Tick>} ticks
     * @returns {RunResult}
     */
    advance(ticks) {
        const ret = wasm.incrementalsession_advance(this.__wbg_ptr, ticks);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * @returns {number}
     */
    get committedBars() {
        const ret = wasm.incrementalsession_committedBars(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @returns {boolean}
     */
    get failed() {
        const ret = wasm.incrementalsession_failed(this.__wbg_ptr);
        return ret !== 0;
    }
    /**
     * Validate and install a compiled program, then execute the confirmed
     * prefix of bars exactly once.
     * @param {Program} program
     * @param {MarketData} market_data
     * @param {RunOptions | null} [run_options]
     */
    constructor(program, market_data, run_options) {
        const ret = wasm.incrementalsession_new(program, market_data, run_options);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        IncrementalSessionFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * @returns {number}
     */
    get residentBars() {
        const ret = wasm.incrementalsession_residentBars(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * Current result after history initialization or the latest advance.
     * @returns {RunResult}
     */
    result() {
        const ret = wasm.incrementalsession_result(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) IncrementalSession.prototype[Symbol.dispose] = IncrementalSession.prototype.free;

/**
 * Immutable owned market data for repeated program evaluations. The primary
 * dataset is limited to one million bars; optional host feeds use the normal
 * `MarketData` contract. Call `free()` when the campaign is finished.
 */
export class PreparedDataset {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PreparedDatasetFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_prepareddataset_free(ptr, 0);
    }
    /**
     * @returns {number}
     */
    barCount() {
        const ret = wasm.prepareddataset_barCount(this.__wbg_ptr);
        return ret >>> 0;
    }
    /**
     * @param {Float64Array} columns
     * @param {MarketData} metadata
     */
    constructor(columns, metadata) {
        const ptr0 = passArrayF64ToWasm0(columns, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.prepareddataset_new(ptr0, len0, metadata);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        PreparedDatasetFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Owned primary-lane bytes only; excludes optional metadata and host feeds.
     * @returns {number}
     */
    primaryBytes() {
        const ret = wasm.prepareddataset_primaryBytes(this.__wbg_ptr);
        return ret >>> 0;
    }
}
if (Symbol.dispose) PreparedDataset.prototype[Symbol.dispose] = PreparedDataset.prototype.free;

/**
 * Immutable validated code held in Wasm. Call `free()` on eviction; each run
 * still creates fresh evaluation and broker state, including input overrides.
 */
export class PreparedProgram {
    static __wrap(ptr) {
        const obj = Object.create(PreparedProgram.prototype);
        obj.__wbg_ptr = ptr;
        PreparedProgramFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PreparedProgramFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_preparedprogram_free(ptr, 0);
    }
    /**
     * @param {Program} program
     */
    constructor(program) {
        const ret = wasm.preparedprogram_new(program);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        PreparedProgramFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Bulk input uses six contiguous f64 lanes: open/high/low/close/volume/time.
     * Metadata is a normal `MarketData` object with empty primary lanes. All
     * optional host feeds remain supported. Times must be safe integer ms.
     * `numeric_plots` explicitly omits visual/color/drawing output channels;
     * the full strategy report and diagnostics remain available. Numeric
     * output lanes are owned `Float64Array` values, independent of later memory grows.
     * @param {Float64Array} columns
     * @param {MarketData} metadata
     * @param {RunOptions | null | undefined} options
     * @param {boolean} numeric_plots
     * @returns {RunResult | NumericRunResult}
     */
    runColumns(columns, metadata, options, numeric_plots) {
        const ptr0 = passArrayF64ToWasm0(columns, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.preparedprogram_runColumns(this.__wbg_ptr, ptr0, len0, metadata, options, numeric_plots);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Reuse immutable market data without copying it across the JS boundary.
     * Every evaluation still creates fresh runtime, input and broker state.
     * @param {PreparedDataset} data
     * @param {RunOptions | null | undefined} options
     * @param {boolean} numeric_plots
     * @returns {RunResult | NumericRunResult}
     */
    runDataset(data, options, numeric_plots) {
        _assertClass(data, PreparedDataset);
        const ret = wasm.preparedprogram_runDataset(this.__wbg_ptr, data.__wbg_ptr, options, numeric_plots);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
}
if (Symbol.dispose) PreparedProgram.prototype[Symbol.dispose] = PreparedProgram.prototype.free;

/**
 * The `{data, runOptions, bars}` JSON that a linked chart module's
 * `chartInit` reads. Pass the live `runOptions` object: its `Map`-backed
 * `inputs` and `externalSources` are encoded as objects here, which
 * `JSON.stringify` would turn into `{}`.
 * @param {MarketData} data
 * @param {RunOptions | null | undefined} run_options
 * @param {number} bars
 * @returns {string}
 */
export function chartRequestJson(data, run_options, bars) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ret = wasm.chartRequestJson(data, run_options, bars);
        var ptr1 = ret[0];
        var len1 = ret[1];
        if (ret[3]) {
            ptr1 = 0; len1 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred2_0 = ptr1;
        deferred2_1 = len1;
        return getStringFromWasm0(ptr1, len1);
    } finally {
        wasm.__wbindgen_free(deferred2_0, deferred2_1, 1);
    }
}

/**
 * Compile Pine Script® source. Returns the generated
 * `CompileResult` contract. Debug fields and `program` are always present on
 * that object and use `null` when their output was not requested or produced.
 * @param {string} source
 * @param {CompileOptions | null} [options]
 * @returns {CompileResult}
 */
export function compile(source, options) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compile(ptr0, len0, options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compile and execute against data described by the generated `MarketData`
 * contract. `mintick` defaults to 0.01. The generated `RunOptions` contract
 * covers budgets, input and external-source maps, realtime execution,
 * profiling, and strategy overrides. The cumulative instruction, string, and
 * VM-owned-memory defaults are one billion units, 32 MiB, and 256 MiB
 * respectively; exhaustion returns the corresponding structured runtime
 * error. `realtime` is `{ ticks: Tick[] }`; when
 * `realtimeTrace` is true the `RunResult` carries a per-tick `realtimeTrace`.
 * Returns a `RunResult`; plot values use `null` for `na`.
 * @param {string} source
 * @param {MarketData} market_data
 * @param {CompileOptions | null} [compile_options]
 * @param {RunOptions | null} [run_options]
 * @returns {RunResult}
 */
export function compileAndRun(source, market_data, compile_options, run_options) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compileAndRun(ptr0, len0, market_data, compile_options, run_options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compile against a set of importable libraries and, on success, execute —
 * the library-linking counterpart of `compileAndRun`. `libraries` follows
 * `compileWithLibraries` (an array of `[importPath, source]` pairs);
 * `market_data` and `run_options` follow `compileAndRun`. Returns a
 * `RunResult`; diagnostics attribute to sources via `span.source` (0 = main
 * buffer, `i + 1` = `libraries[i]`).
 * @param {string} source
 * @param {Libraries | null | undefined} libraries
 * @param {MarketData} market_data
 * @param {CompileOptions | null} [compile_options]
 * @param {RunOptions | null} [run_options]
 * @returns {RunResult}
 */
export function compileAndRunWithLibraries(source, libraries, market_data, compile_options, run_options) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compileAndRunWithLibraries(ptr0, len0, libraries, market_data, compile_options, run_options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * `compileProgramToWasm` for a chart module that imports nothing: the
 * VM that an ordinary native chart module calls through its
 * `host.vm` import is linked into the module instead (docs/aot.md §14).
 *
 * The result has the shape `compileProgramToWasm` returns, with `linkedVm:
 * true` and `importsVm: false`. The module exports `chartAlloc`,
 * `chartInit` and `chartCommand` beside `memory`, `prepare` and `run`: its
 * loader passes the run's request to `chartInit` and reads the host's side
 * of the result through `chartCommand`, where the loader of an importing
 * module calls `AotHost`.
 *
 * A linked host keeps full colors and resolves string and color inputs
 * before the run, so a program whose colors send `compileProgramToWasm` to
 * the interpreter-hosted tier compiles natively here. Returns `{
 * unsupported: string }` for a program the native tier refuses, and from a
 * compiler built without the chart runtime.
 * @param {Program} program
 * @returns {CsawCompileResult}
 */
export function compileChartWasmProgram(program) {
    const ret = wasm.compileChartWasmProgram(program);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Ahead-of-time compile an already-compiled program (`CompileResult.program`
 * / the artifact envelope's payload) into a per-script WebAssembly
 * module (docs/aot.md). For every valid program, returns a wasm byte array
 * plus its ABI/layout metadata: `abiVersion`, `slotCount`, `plotCount`,
 * `ring`, `maxStack`, `executionMode`, `nativeBlocker`, `linksTa`,
 * `linksRuntime`, `alertSites`, `importsVm`, `hostSites`,
 * `hostSitesInLoops`, `nativeHeap`,
 * `nativeHeapHot`, `distanceScanKernels`, `vmHeapResidual`, `importsInterpreter`, `hostBroker`,
 * `linkedVm`, `scratchCells`, and `sourceInputs`. `hostBroker` marks a strategy chart module whose broker is
 * the `AotHost`'s: read its results with `AotHost.drainStrategy`. `executionMode` is `native` when strict lowering succeeds and
 * `hosted` when the module's `run` delegates to the PineWASM interpreter;
 * hosted results retain the first native blocker as optimization metadata.
 * `{ unsupported: string }` is reserved for invalid/tampered programs.
 * @param {Program} program
 * @returns {CsawCompileResult}
 */
export function compileProgramToWasm(program) {
    const ret = wasm.compileProgramToWasm(program);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compile source and retain its CSIL in this Wasm instance. The result has
 * the usual diagnostics, timings and requested debug fields; `program` is an
 * immutable `CompiledProgram` handle rather than serialized CSIL. Libraries
 * have exactly the same limits and resolution rules as `compileWithLibraries`.
 * Call the handle's `free()` when it is no longer needed.
 * @param {string} source
 * @param {Libraries | null | undefined} libraries
 * @param {CompileOptions | null} [options]
 * @returns {ResidentCompileResult}
 */
export function compileResident(source, libraries, options) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compileResident(ptr0, len0, libraries, options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compile an already-compiled program (`CompileResult.program` — the same
 * input `compileProgramToWasm` takes) into an **standalone WebAssembly v1** consumer
 * artifact: zero imports, exactly `memory` plus the five spec'd exports,
 * instantiable by a hardened host that knows nothing about CSAW headers,
 * lanes, or plots (docs/aot.md, "The standalone WebAssembly export mode").
 *
 * This is `compileProgramToWasm`'s sibling, not its replacement. That
 * one emits a standard CSAW v6 artifact, whose module **may import
 * `host.vm`** and which therefore only a PineWASM-aware loader can run;
 * this one refuses such programs rather than emitting them.
 *
 * `options` is `{ signal_plot?: number | bigint | null, module_type: 'strategy'
 * | 'indicator', signal_semantics?: 'position-events' | 'posture-events' |
 * null, max_collection_elements?: number | null, signal_slice?: boolean |
 * null }`. Returns `{ wasm: Uint8Array,
 * moduleType, signalPlot, moduleSha256 }` on success, and on refusal the structured
 * `{ refused: { code, message, imports?, feature?, class, kind, site? } }` — a
 * value, not a thrown string, because refusal is the ordinary outcome (only
 * the standalone subset is standalone WebAssembly-eligible) and the host must
 * branch on the class. Throwing stays reserved for a malformed
 * `program`/`options` argument, as everywhere else in this crate.
 *
 * `class` is `"capability"` for a declared limit of the compiler or of the
 * requested build, and `"internal"` for a refusal no program this compiler's
 * front end produced should reach: for such a program it is a compiler
 * defect to report, and for a hand-built, stale or tampered program it is an
 * ordinary rejection. `code` does not separate the two: an unsupported
 * opcode and a type conflict both arrive as
 * `StandaloneWasmProgramUnsupported`. `kind` is the compiler's name for the
 * refusal (`UnsupportedOpcode`, `TypeConflict`, ...), finer than `code` and
 * stable across programs. `site`, when the compiler reports one, is
 * `{ pc }`, `{ input }` or `{ plot }`.
 *
 * `code` is one of:
 *
 * - `StandaloneWasmNotStandalone` — the program needs `host.vm`; `imports`
 *   names them, and `feature` names the Pine calls that need it
 *   (comma-separated). The dominant refusal by a wide margin.
 * - `StandaloneWasmSourceInputUnsupported` — an `input.source` whose default is not one
 *   of the six raw builtin lanes the standalone WebAssembly wire format carries.
 * - `StandaloneWasmNoDesignatedPlot` — multi-plot with no `signal_plot`, an index out of
 *   range, or a `signal_plot` passed for an `indicator`-type module or a
 *   `strategy()` source.
 * - `StandaloneWasmAuditFailed` — the emitted bytes failed the producer-side standalone WebAssembly audit.
 *   An engine bug to report, never a user error.
 * - `StandaloneWasmStrategyFeatureUnsupported` — a `strategy()` script using a feature
 *   the native broker cannot export yet (`calc_on_order_fills`,
 *   unsupported currency codes, per-trade accessors, …); `feature` names it.
 * - `StandaloneWasmProgramUnsupported` — outside the AOT subset entirely (unsupported
 *   opcode, invalid/tampered CSIL, CSIL-version skew).
 * @param {Program} program
 * @param {StandaloneWasmOptions} options
 * @returns {StandaloneWasmCompileResult}
 */
export function compileStandaloneWasmProgram(program, options) {
    const ret = wasm.compileStandaloneWasmProgram(program, options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compile Pine Script® source with a set of importable libraries.
 * `libraries` is an array of `[importPath, source]` pairs, where `importPath`
 * is `Owner/Name/Version`; each `import` in `source` resolves against
 * this map **only** (no network). Returns a `CompileResult` (the same shape
 * as `compile`). An `import` whose path is absent from the map is an
 * unresolved-import diagnostic (`E0243`).
 * @param {string} source
 * @param {Libraries | null | undefined} libraries
 * @param {CompileOptions | null} [options]
 * @returns {CompileResult}
 */
export function compileWithLibraries(source, libraries, options) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.compileWithLibraries(ptr0, len0, libraries, options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Versioned capability discovery; old bundles do not expose this export.
 * @returns {LanguageCapabilities}
 */
export function languageCapabilities() {
    const ret = wasm.languageCapabilities();
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Query the explicit in-memory document set. Does not access the filesystem
 * or any host application state.
 * @param {LanguageQueryRequest} request
 * @returns {LanguageQueryResponse}
 */
export function languageQuery(request) {
    const ret = wasm.languageQuery(request);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Hierarchical program outline from the AST (`crates/pinewasm_lsp`
 * outline.rs): declaration, imports, inputs grouped by their `group=`
 * titles, variables, functions with locals, types, and the plot/alert/
 * strategy output surface. Parse-tolerant; zero-based lines. Sources larger
 * than 1 MiB reject before indexing or parsing.
 * @param {string} source
 * @returns {ReadonlyArray<OutlineNode>}
 */
export function outline(source) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.outline(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Machine-readable rendering domains generated from Rust's Serde models.
 * Its integers, including `schemaVersion`, are JavaScript numbers.
 * @returns {RenderingContract}
 */
export function renderingContract() {
    const ret = wasm.renderingContract();
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Execute an already-compiled program (`CompileResult.program`, previously
 * returned by `compile`/`compileAndRun`) against fresh market data /
 * run options WITHOUT recompiling — CSIL is a durable, versioned artifact,
 * and this is its cached-rerun entry point (input-override changes route
 * here). The program is re-validated before execution; a tampered or
 * version-skewed program yields a structured `InvalidProgram` runtime error
 * in the returned `RunResult`, never a panic.
 * @param {Program} program
 * @param {MarketData} market_data
 * @param {RunOptions | null} [run_options]
 * @returns {RunResult}
 */
export function runProgram(program, market_data, run_options) {
    const ret = wasm.runProgram(program, market_data, run_options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Find-in-files over in-memory sources, powered by ripgrep's regex engine
 * (`grep-regex`; see `crates/pinewasm_search`). `files` is
 * `[{ path, content }]`, `options` is `{ caseSensitive, smartCase,
 * wholeWord, isRegex, maxResults }`; returns `{ files: [{ path, matches:
 * [{ line, lineText, ranges: [[startCol, endCol]] }] }], hitLimit, total }`
 * with zero-based lines and UTF-16 columns. Invalid patterns reject.
 * @param {ReadonlyArray<SearchFile>} files
 * @param {string} query
 * @param {SearchOptions} options
 * @returns {SearchResults}
 */
export function searchFiles(files, query, options) {
    const ret = wasm.searchFiles(files, query, options);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Install the panic hook so an unexpected Rust panic surfaces as a
 * readable JavaScript stack trace instead of an opaque
 * `unreachable` trap.
 */
export function start() {
    wasm.start();
}

/**
 * Parse-only document symbols for the Outline view. Error-tolerant: a source
 * that no longer compiles still yields the symbols its parse tree carries.
 * Sources larger than 1 MiB reject before indexing or parsing.
 * @param {string} source
 * @returns {ReadonlyArray<DocumentSymbol>}
 */
export function symbols(source) {
    const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.symbols(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}

/**
 * Compiler/CSIL/language/rendering-contract version info:
 * `{ compilerVersion, ilVersion, languageVersion, renderingContractVersion, tzdataVersion, sourceRevision? }`.
 * @returns {VersionInfo}
 */
export function version() {
    const ret = wasm.version();
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return takeFromExternrefTable0(ret[0]);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg_Error_408e67f47ca7b58b: function(arg0, arg1) {
            const ret = Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_Number_3890faa6d3ff057d: function(arg0) {
            const ret = Number(arg0);
            return ret;
        },
        __wbg_String_8564e559799eccda: function(arg0, arg1) {
            const ret = String(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_bigint_get_as_i64_c4ecf48528083721: function(arg0, arg1) {
            const v = arg1;
            const ret = typeof(v) === 'bigint' ? v : undefined;
            getDataViewMemory0().setBigInt64(arg0 + 8 * 1, isLikeNone(ret) ? BigInt(0) : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_boolean_get_c9c83ebd41b34df3: function(arg0) {
            const v = arg0;
            const ret = typeof(v) === 'boolean' ? v : undefined;
            return isLikeNone(ret) ? 0xFFFFFF : ret ? 1 : 0;
        },
        __wbg___wbindgen_copy_to_typed_array_c7f28e53671b41e8: function(arg0, arg1, arg2) {
            new Uint8Array(arg2.buffer, arg2.byteOffset, arg2.byteLength).set(getArrayU8FromWasm0(arg0, arg1));
        },
        __wbg___wbindgen_debug_string_a57024b9c6e4a48b: function(arg0, arg1) {
            const ret = debugString(arg1);
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_in_ac983077f137f2e6: function(arg0, arg1) {
            const ret = arg0 in arg1;
            return ret;
        },
        __wbg___wbindgen_is_bigint_8ffbbef442139384: function(arg0) {
            const ret = typeof(arg0) === 'bigint';
            return ret;
        },
        __wbg___wbindgen_is_function_5e4570eb24ffa122: function(arg0) {
            const ret = typeof(arg0) === 'function';
            return ret;
        },
        __wbg___wbindgen_is_null_7d13f41e1a2d5140: function(arg0) {
            const ret = arg0 === null;
            return ret;
        },
        __wbg___wbindgen_is_object_a2790eb24c211ea0: function(arg0) {
            const val = arg0;
            const ret = typeof(val) === 'object' && val !== null;
            return ret;
        },
        __wbg___wbindgen_is_string_e6f02f0ea5f20a32: function(arg0) {
            const ret = typeof(arg0) === 'string';
            return ret;
        },
        __wbg___wbindgen_is_undefined_6cff064c44e0d823: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_jsval_eq_0a18949a61670320: function(arg0, arg1) {
            const ret = arg0 === arg1;
            return ret;
        },
        __wbg___wbindgen_jsval_loose_eq_acf2776254a8d832: function(arg0, arg1) {
            const ret = arg0 == arg1;
            return ret;
        },
        __wbg___wbindgen_number_get_136b9679cab35cfb: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'number' ? obj : undefined;
            getDataViewMemory0().setFloat64(arg0 + 8 * 1, isLikeNone(ret) ? 0 : ret, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, !isLikeNone(ret), true);
        },
        __wbg___wbindgen_string_get_d154f1e671052120: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_bb96b2010945f0bc: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_call_1c5886ab9c57d1c7: function() { return handleError(function (arg0, arg1) {
            const ret = arg0.call(arg1);
            return ret;
        }, arguments); },
        __wbg_charCodeAt_ee49a2dd698e4f66: function(arg0, arg1) {
            const ret = arg0.charCodeAt(arg1 >>> 0);
            return ret;
        },
        __wbg_compiledprogram_new: function(arg0) {
            const ret = CompiledProgram.__wrap(arg0);
            return ret;
        },
        __wbg_create_0c1d83177e3fa8a0: function(arg0) {
            const ret = Object.create(arg0);
            return ret;
        },
        __wbg_defineProperty_fd52ca8062acf9a6: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.defineProperty(arg0, arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_done_669171204c3dcae2: function(arg0) {
            const ret = arg0.done;
            return ret;
        },
        __wbg_encode_dca1cc168c794d1f: function() { return handleError(function (arg0, arg1) {
            const ret = arg0.encode(arg1);
            return ret;
        }, arguments); },
        __wbg_entries_7774d489e1da5f4f: function(arg0) {
            const ret = Object.entries(arg0);
            return ret;
        },
        __wbg_error_757e9472f8410341: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_from_74f3d90e0ff11240: function(arg0) {
            const ret = Array.from(arg0);
            return ret;
        },
        __wbg_getOwnPropertyDescriptor_29060a1705edd8fd: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.getOwnPropertyDescriptor(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_getPrototypeOf_28594fd8c494d87a: function(arg0) {
            const ret = Object.getPrototypeOf(arg0);
            return ret;
        },
        __wbg_getPrototypeOf_55a24d07487f0509: function() { return handleError(function (arg0) {
            const ret = Reflect.getPrototypeOf(arg0);
            return ret;
        }, arguments); },
        __wbg_get_971a0c45d172643f: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_c0c8f8d7da0c03dd: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_d173c0308df22d37: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.get(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_get_unchecked_e20b893aeafc3fca: function(arg0, arg1) {
            const ret = arg0[arg1 >>> 0];
            return ret;
        },
        __wbg_get_with_ref_key_6412cf3094599694: function(arg0, arg1) {
            const ret = arg0[arg1];
            return ret;
        },
        __wbg_has_b3a6e6d0d28295fa: function() { return handleError(function (arg0, arg1) {
            const ret = Reflect.has(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_instanceof_ArrayBuffer_993d02d2d254cad1: function(arg0) {
            let result;
            try {
                result = arg0 instanceof ArrayBuffer;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Map_9a4d6ead180ae3a9: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Map;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_instanceof_Uint8Array_f935dbb0aa7cdeed: function(arg0) {
            let result;
            try {
                result = arg0 instanceof Uint8Array;
            } catch (_) {
                result = false;
            }
            const ret = result;
            return ret;
        },
        __wbg_isArray_6339f732981044bf: function(arg0) {
            const ret = Array.isArray(arg0);
            return ret;
        },
        __wbg_isArray_a5ddc352276ef267: function() { return handleError(function (arg0) {
            const ret = Array.isArray(arg0);
            return ret;
        }, arguments); },
        __wbg_isSafeInteger_f3d6cd19ccfe4512: function(arg0) {
            const ret = Number.isSafeInteger(arg0);
            return ret;
        },
        __wbg_isWellFormed_4fc485765bc87002: function() { return handleError(function (arg0) {
            const ret = arg0.isWellFormed();
            return ret;
        }, arguments); },
        __wbg_iterator_5cebbb86e33c6dd6: function() {
            const ret = Symbol.iterator;
            return ret;
        },
        __wbg_length_36bd29c6848c2144: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_7afd83ae4ddf324f: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_length_ecfa2c63d3d0d82c: function(arg0) {
            const ret = arg0.length;
            return ret;
        },
        __wbg_new_116be93542d39019: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_1c30565e591d89a2: function() { return handleError(function () {
            const ret = new TextEncoder();
            return ret;
        }, arguments); },
        __wbg_new_227d7c05414eb861: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_new_77cc4f4f472aeb81: function(arg0) {
            const ret = new Uint8Array(arg0);
            return ret;
        },
        __wbg_new_cdf041679ded4c5f: function() {
            const ret = new Map();
            return ret;
        },
        __wbg_new_ebe3e0f6837f0879: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_new_from_slice_3eea173078478cfe: function(arg0, arg1) {
            const ret = new Uint8Array(getArrayU8FromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_new_from_slice_f6e95bc2809a2b07: function(arg0, arg1) {
            const ret = new Float64Array(getArrayF64FromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_next_42cf16ee0dafc9e2: function() { return handleError(function (arg0) {
            const ret = arg0.next();
            return ret;
        }, arguments); },
        __wbg_next_8f26b64fa5e9f64b: function(arg0) {
            const ret = arg0.next;
            return ret;
        },
        __wbg_now_d80472484c4f7957: function() {
            const ret = performance.now();
            return ret;
        },
        __wbg_ownKeys_49880e0197268893: function() { return handleError(function (arg0) {
            const ret = Reflect.ownKeys(arg0);
            return ret;
        }, arguments); },
        __wbg_prototypesetcall_de8e0d9553586985: function(arg0, arg1, arg2) {
            Uint8Array.prototype.set.call(getArrayU8FromWasm0(arg0, arg1), arg2);
        },
        __wbg_push_adb0107829f02d75: function(arg0, arg1) {
            const ret = arg0.push(arg1);
            return ret;
        },
        __wbg_setPrototypeOf_303e888767470c0a: function() { return handleError(function (arg0, arg1) {
            const ret = Object.setPrototypeOf(arg0, arg1);
            return ret;
        }, arguments); },
        __wbg_set_014226dfeca53178: function(arg0, arg1, arg2) {
            const ret = arg0.set(arg1, arg2);
            return ret;
        },
        __wbg_set_6be42768c690e380: function(arg0, arg1, arg2) {
            arg0[arg1] = arg2;
        },
        __wbg_set_8155bb79a948541b: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.set(arg0, arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_set_a80955eb93b145c6: function(arg0, arg1, arg2) {
            arg0[arg1 >>> 0] = arg2;
        },
        __wbg_set_configurable_94883207305a5329: function(arg0, arg1) {
            arg0.configurable = arg1 !== 0;
        },
        __wbg_set_enumerable_646f97870f2cd8d9: function(arg0, arg1) {
            arg0.enumerable = arg1 !== 0;
        },
        __wbg_set_value_4ff9f1104945e4b5: function(arg0, arg1) {
            arg0.value = arg1;
        },
        __wbg_set_writable_049c647c6362c55d: function(arg0, arg1) {
            arg0.writable = arg1 !== 0;
        },
        __wbg_stack_3b0d974bbf31e44f: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32(arg0 + 4 * 1, len1, true);
            getDataViewMemory0().setInt32(arg0 + 4 * 0, ptr1, true);
        },
        __wbg_value_1e2369fab29b420e: function(arg0) {
            const ret = arg0.value;
            return ret;
        },
        __wbindgen_cast_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000002: function(arg0) {
            // Cast intrinsic for `I64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_cast_0000000000000003: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_cast_0000000000000004: function(arg0) {
            // Cast intrinsic for `U64 -> Externref`.
            const ret = BigInt.asUintN(64, arg0);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            const offset = table.grow(4);
            table.set(0, undefined);
            table.set(offset + 0, undefined);
            table.set(offset + 1, null);
            table.set(offset + 2, true);
            table.set(offset + 3, false);
        },
    };
    return {
        __proto__: null,
        "./pinewasm_bg.js": import0,
    };
}

const AotHostFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_aothost_free(ptr, 1));
const CompiledProgramFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_compiledprogram_free(ptr, 1));
const IncrementalSessionFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_incrementalsession_free(ptr, 1));
const PreparedDatasetFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_prepareddataset_free(ptr, 1));
const PreparedProgramFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_preparedprogram_free(ptr, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function _assertClass(instance, klass) {
    if (!(instance instanceof klass)) {
        throw new Error(`expected instance of ${klass.name}`);
    }
}

function debugString(val) {
    // primitive types
    const type = typeof val;
    if (type == 'number' || type == 'boolean' || val == null) {
        return  `${val}`;
    }
    if (type == 'string') {
        return `"${val}"`;
    }
    if (type == 'symbol') {
        const description = val.description;
        if (description == null) {
            return 'Symbol';
        } else {
            return `Symbol(${description})`;
        }
    }
    if (type == 'function') {
        const name = val.name;
        if (typeof name == 'string' && name.length > 0) {
            return `Function(${name})`;
        } else {
            return 'Function';
        }
    }
    // objects
    if (Array.isArray(val)) {
        const length = val.length;
        let debug = '[';
        if (length > 0) {
            debug += debugString(val[0]);
        }
        for(let i = 1; i < length; i++) {
            debug += ', ' + debugString(val[i]);
        }
        debug += ']';
        return debug;
    }
    // Test for built-in
    const builtInMatches = /\[object ([^\]]+)\]/.exec(toString.call(val));
    let className;
    if (builtInMatches && builtInMatches.length > 1) {
        className = builtInMatches[1];
    } else {
        // Failed to match the standard '[object ClassName]'
        return toString.call(val);
    }
    if (className == 'Object') {
        // we're a user defined class or Object
        // JSON.stringify avoids problems with cycles, and is generally much
        // easier than looping through ownProperties of `val`.
        try {
            return 'Object(' + JSON.stringify(val) + ')';
        } catch (_) {
            return 'Object';
        }
    }
    // errors
    if (val instanceof Error) {
        return `${val.name}: ${val.message}\n${val.stack}`;
    }
    // TODO we could test for more things here, like `Set`s and `Map`s.
    return className;
}

function getArrayF64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getFloat64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedBigUint64ArrayMemory0 = null;
function getBigUint64ArrayMemory0() {
    if (cachedBigUint64ArrayMemory0 === null || cachedBigUint64ArrayMemory0.byteLength === 0) {
        cachedBigUint64ArrayMemory0 = new BigUint64Array(wasm.memory.buffer);
    }
    return cachedBigUint64ArrayMemory0;
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

let cachedFloat64ArrayMemory0 = null;
function getFloat64ArrayMemory0() {
    if (cachedFloat64ArrayMemory0 === null || cachedFloat64ArrayMemory0.byteLength === 0) {
        cachedFloat64ArrayMemory0 = new Float64Array(wasm.memory.buffer);
    }
    return cachedFloat64ArrayMemory0;
}

function getStringFromWasm0(ptr, len) {
    return decodeText(ptr >>> 0, len);
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getBigUint64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passArrayF64ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 8, 8) >>> 0;
    getFloat64ArrayMemory0().set(arg, ptr / 8);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(ptr, len) {
    numBytesDecoded += len;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true, fatal: true });
        cachedTextDecoder.decode();
        numBytesDecoded = len;
    }
    return cachedTextDecoder.decode(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedBigUint64ArrayMemory0 = null;
    cachedDataViewMemory0 = null;
    cachedFloat64ArrayMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;


    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('pinewasm_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
