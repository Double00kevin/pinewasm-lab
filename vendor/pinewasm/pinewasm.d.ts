/* tslint:disable */
/* eslint-disable */

export type LanguageCapability = 'analyze' | 'hover' | 'definition' | 'references' | 'codeActions' | 'prepareRename' | 'rename';
export interface LanguagePosition { line: number; character: number; }
export interface LanguageRange { start: LanguagePosition; end: LanguagePosition; }
export interface LanguageDocument { id: string; version: string; source: string; }
export interface LanguageLibrary extends LanguageDocument { importPath: string; }
export interface LanguageQueryRequest { schemaVersion: 1; capability: LanguageCapability; document: LanguageDocument; libraries?: LanguageLibrary[]; position?: LanguagePosition; range?: LanguageRange; newName?: string; includeDeclaration?: boolean; }
export interface LanguageLocation { documentId: string; documentVersion: string; range: LanguageRange; }
export interface LanguageEdit { documentId: string; documentVersion: string; startUtf16: number; endUtf16: number; text: string; }
export interface LanguageDiagnostic { severity: 'error' | 'warning'; code: string | null; message: string; labels: { message: string; location: LanguageLocation | null }[]; notes: string[]; }
export type LanguageQueryData = null | LanguageLocation | LanguageLocation[] | { success: boolean; diagnostics: LanguageDiagnostic[] } | { markdown: string; range: LanguageRange } | { range: LanguageRange } | { edits: LanguageEdit[] } | { title: string; diagnosticCode: string | null; edits: LanguageEdit[] }[];
export interface LanguageQueryResponse { schemaVersion: 1; serviceVersion: string; capability: LanguageCapability; documentId: string; documentVersion: string; data: LanguageQueryData; }
export interface LanguageCapabilities { schemaVersion: 1; serviceVersion: string; capabilities: LanguageCapability[]; maxSourceBytes: number; maxResults: number; maxResolutionWork: number; }



export {};

/** A JavaScript input accepted for a Rust `i64`, `u64`, or `usize`. */
export type IntegerInput = number | bigint;

/** A scalar Pine value returned by the VM. Pine `na` is `null`. */
export type PineValue = null | boolean | number | bigint | string;

/** One in-memory Pine library: `[importPath, source]`. */
export type LibraryPair = readonly [importPath: string, source: string];
export type Libraries = ReadonlyArray<LibraryPair>;

/** String-keyed host tables accept either a plain object or a native JavaScript Map. */
export type StringTable<T> = { readonly [key: string]: T } | Map<string, T>;

interface CompileOptionFlags {
    readonly chartBackground?: readonly [number, number, number];
    readonly chartForeground?: readonly [number, number, number];
    readonly emitAst?: boolean;
    readonly emitHir?: boolean;
    readonly emitMir?: boolean;
    readonly disableDistanceScanOptimization?: boolean;
}

/**
 * Request at most one spelling of the CSIL debug output. `emitIl` is the
 * established wire name; `emitCsil` is its accepted descriptive alias.
 */
export type CompileOptions = CompileOptionFlags & (
| { readonly emitIl?: boolean; readonly emitCsil?: never }
| { readonly emitIl?: never; readonly emitCsil?: boolean }
);

export interface SourceSpan {
    readonly source: number;
    readonly start: number;
    readonly end: number;
}

export type DiagnosticSeverity = "error" | "warning";

export interface DiagnosticLabel {
    readonly span: SourceSpan;
    readonly message: string;
}

export interface Diagnostic {
    readonly severity: DiagnosticSeverity;
    readonly code: string | null;
    readonly message: string;
    readonly labels: ReadonlyArray<DiagnosticLabel>;
    readonly notes: ReadonlyArray<string>;
}

export interface PhaseTimings {
    readonly parseMs: number;
    readonly librariesMs: number;
    readonly semanticsMs: number;
    readonly mirMs: number;
    readonly ilMs: number;
    readonly validateMs: number;
    readonly dumpsMs: number;
    readonly totalMs: number;
}

declare const pineWasmProgram: unique symbol;

/**
 * A validated CSIL program produced by this package.
 *
 * Its input manifest is inspectable. The branded type stops callers from
 * constructing the rest of the versioned artifact in TypeScript.
 */
export interface Program {
    readonly inputs: ReadonlyArray<InputDeclaration>;
    readonly [pineWasmProgram]: never;
}

export interface CompileResult {
    readonly success: boolean;
    readonly diagnostics: ReadonlyArray<Diagnostic>;
    readonly astDebug: string | null;
    readonly hirDebug: string | null;
    readonly mirDebug: string | null;
    readonly ilText: string | null;
    readonly program: Program | null;
    readonly timings?: PhaseTimings;
}

/** Same compilation result, with immutable CSIL retained in this Wasm instance.
 * Free the handle on eviction. No source-edit or execution-state cache is used.
 */
export interface ResidentCompileResult extends Omit<CompileResult, "program"> {
    readonly program: CompiledProgram | null;
}

export type InputKind =
| "Int"
| "Float"
| "Bool"
| "String"
| "Color"
| "Source"
| "Price"
| "Time"
| "Enum";

export type InputWidget =
| "standard"
| "string"
| "text_area"
| "timeframe"
| "session"
| "symbol";

export type InputDisplay = "all" | "none" | "data_window" | "status_line";

/** The eight builtin series Pine permits as `input.source` selections. */
export type InputSource =
| "Open"
| "High"
| "Low"
| "Close"
| "Hl2"
| "Hlc3"
| "Ohlc4"
| "Hlcc4";

/** A plot of another compiled script, identified by the host's id for that script, its plot slot and its plot label. */
export interface ExternalSourceRef {
    readonly scriptId: string;
    readonly plotSlot: number;
    readonly plotLabel: string;
}

/**
 * Input values use Serde's externally tagged representation, so exactly one
 * variant tag must be present. In particular, a raw number is not an integer
 * override; use `{ Int: value }`.
 * `InputValue` is the wider form a JavaScript host may supply when overriding
 * an input: an enum override may omit `member` and `title`. Compiler-authored
 * input metadata uses `DeclaredInputValue`, which always carries an enum's
 * `member` and nullable `title` and always emits `Int` as `bigint`.
 */
type InputValueTag =
| "Int"
| "Float"
| "Bool"
| "String"
| "Color"
| "Source"
| "ExternalSource"
| "Enum";

type TaggedInputValue<Tag extends InputValueTag, Value> =
{ readonly [Field in Tag]: Value } &
{ readonly [Other in Exclude<InputValueTag, Tag>]?: never };

type InputValueOf<IntValue, EnumValue> =
| TaggedInputValue<"Int", IntValue>
| TaggedInputValue<"Float", number>
| TaggedInputValue<"Bool", boolean>
| TaggedInputValue<"String", string>
| TaggedInputValue<"Color", { readonly r: number; readonly g: number; readonly b: number; readonly t: number }>
| TaggedInputValue<"Source", InputSource>
| TaggedInputValue<"ExternalSource", ExternalSourceRef>
| TaggedInputValue<"Enum", EnumValue>;

/** An input value a host may supply as an override. */
export type InputValue = InputValueOf<number | bigint | string, { readonly name: string; readonly index: number; readonly member?: string; readonly title?: string | null }>;

/** An input value in compiler-authored metadata. It is also a valid `InputValue`. */
export type DeclaredInputValue = InputValueOf<bigint, { readonly name: string; readonly index: number; readonly member: string; readonly title: string | null }>;

export interface InputConstraints {
    readonly min: DeclaredInputValue | null;
    readonly max: DeclaredInputValue | null;
    readonly step: DeclaredInputValue | null;
    readonly options: ReadonlyArray<DeclaredInputValue>;
}

export interface InputActiveDirect {
    readonly input: number;
    readonly inverted: boolean;
}

export type InputActiveUnaryOp = "not" | "neg" | "int_to_float";
export type InputActiveBinaryOp =
| "add"
| "sub"
| "mul"
| "div"
| "rem"
| "lt"
| "le"
| "gt"
| "ge"
| "eq"
| "ne"
| "and"
| "or";

export type InputActiveExpression =
| { readonly kind: "value"; readonly value: DeclaredInputValue }
| { readonly kind: "na" }
| { readonly kind: "input"; readonly input: number }
| { readonly kind: "unary"; readonly op: InputActiveUnaryOp; readonly operand: InputActiveExpression }
| { readonly kind: "binary"; readonly op: InputActiveBinaryOp; readonly lhs: InputActiveExpression; readonly rhs: InputActiveExpression }
| { readonly kind: "ternary"; readonly condition: InputActiveExpression; readonly when_true: InputActiveExpression; readonly when_false: InputActiveExpression }
| { readonly kind: "call"; readonly function: string; readonly args: ReadonlyArray<InputActiveExpression> };

export interface InputActive {
    readonly default: boolean;
    readonly dependencies: ReadonlyArray<number>;
    readonly direct: InputActiveDirect | null;
    readonly expression: InputActiveExpression | null;
}

export interface InputDeclaration {
    readonly id: number;
    readonly kind: InputKind;
    readonly widget: InputWidget;
    readonly title: string | null;
    readonly tooltip: string | null;
    readonly inline: string | null;
    readonly group: string | null;
    readonly confirm: boolean;
    readonly display: InputDisplay;
    readonly active: InputActive;
    readonly defval: DeclaredInputValue;
    readonly constraints: InputConstraints;
    readonly span: SourceSpan;
}

/**
 * Symbol metadata is a partial input object. Keys such as
 * `main_tickerid` and `recommendations_buy_strong` deliberately stay
 * snake_case; `type` and `expirationDate` are the two explicit exceptions.
 */
export interface SymbolInfo {
    readonly ticker?: string;
    readonly tickerid?: string;
    readonly currency?: string;
    readonly type?: string;
    /**
     * The exchange timezone: a fixed offset (`"UTC-5"`) or an IANA name
     * (`"America/New_York"`, whose daylight-saving changes are followed).
     * Market data naming any other is refused. Defaults to `"UTC"`.
     */
    readonly timezone?: string;
    readonly basecurrency?: string;
    readonly description?: string;
    readonly country?: string;
    readonly industry?: string;
    readonly sector?: string;
    readonly root?: string;
    readonly prefix?: string;
    readonly session?: string;
    /**
     * The hours the symbol trades, as a session specification on
     * the exchange's clock (`"24x7"`, `"0930-1600"`, `"1700-1600:1234567"`).
     * Higher-timeframe buckets on a non-UTC exchange need it. Empty declares
     * none.
     */
    readonly session_hours?: string;
    readonly volumetype?: string;
    readonly main_tickerid?: string;
    /** ISIN supplied by the symbol provider; empty when unavailable. */
    readonly isin?: string;
    /**
     * `syminfo.current_contract`: the contract the symbol currently follows,
     * as the host supplies it. Empty when unavailable, which reads as `na`.
     */
    readonly current_contract?: string;
    readonly minmove?: IntegerInput;
    readonly pricescale?: IntegerInput;
    readonly pointvalue?: number;
    readonly mincontract?: number;
    readonly expirationDate?: IntegerInput | null;
    readonly employees?: IntegerInput | null;
    readonly shareholders?: IntegerInput | null;
    readonly shares_outstanding_float?: number | null;
    readonly shares_outstanding_total?: number | null;
    readonly recommendations_buy?: IntegerInput | null;
    readonly recommendations_buy_strong?: IntegerInput | null;
    readonly recommendations_date?: IntegerInput | null;
    readonly recommendations_hold?: IntegerInput | null;
    readonly recommendations_sell?: IntegerInput | null;
    readonly recommendations_sell_strong?: IntegerInput | null;
    readonly recommendations_total?: IntegerInput | null;
    readonly target_price_average?: number | null;
    readonly target_price_date?: IntegerInput | null;
    readonly target_price_estimates?: IntegerInput | null;
    readonly target_price_high?: number | null;
    readonly target_price_low?: number | null;
    readonly target_price_median?: number | null;
}

/** Keys under `dividends.*` and `earnings.*` remain snake_case. */
export interface UpcomingEvents {
    readonly dividends_future_amount?: number | null;
    readonly dividends_future_ex_date?: IntegerInput | null;
    readonly dividends_future_pay_date?: IntegerInput | null;
    readonly earnings_future_eps?: number | null;
    readonly earnings_future_period_end_time?: IntegerInput | null;
    readonly earnings_future_revenue?: number | null;
    readonly earnings_future_time?: IntegerInput | null;
}

/** Keys under `volume_row.*` remain snake_case. */
export interface HostVolumeRow {
    readonly buy_volume?: number;
    readonly sell_volume?: number;
    readonly total_volume?: number;
    readonly delta?: number;
    readonly up_price?: number;
    readonly down_price?: number;
    readonly has_buy_imbalance?: boolean;
    readonly has_sell_imbalance?: boolean;
}

/** Keys under `footprint.*` remain snake_case. */
export interface HostFootprint {
    readonly buy_volume?: number;
    readonly sell_volume?: number;
    readonly total_volume?: number;
    readonly delta?: number;
    readonly poc?: number;
    readonly vah?: number;
    readonly val?: number;
    readonly rows?: ReadonlyArray<HostVolumeRow>;
}

/** Host-supplied same-symbol bars for one higher-timeframe request. */
export interface RequestTimeframeBars {
    readonly time: ReadonlyArray<IntegerInput>;
    readonly timeClose: ReadonlyArray<IntegerInput>;
    readonly open: ReadonlyArray<number>;
    readonly high: ReadonlyArray<number>;
    readonly low: ReadonlyArray<number>;
    readonly close: ReadonlyArray<number>;
    readonly volume: ReadonlyArray<number>;
}

export interface MarketData {
    readonly open: ReadonlyArray<number>;
    readonly high: ReadonlyArray<number>;
    readonly low: ReadonlyArray<number>;
    readonly close: ReadonlyArray<number>;
    readonly volume: ReadonlyArray<number>;
    readonly mintick?: number;
    readonly time?: ReadonlyArray<IntegerInput>;
    readonly timeClose?: ReadonlyArray<IntegerInput>;
    readonly requestTimeClose?: StringTable<ReadonlyArray<IntegerInput>>;
    readonly requestBars?: StringTable<RequestTimeframeBars>;
    readonly tradingDay?: ReadonlyArray<IntegerInput>;
    readonly timeframe?: string;
    readonly syminfo?: SymbolInfo;
    readonly requestData?: StringTable<ReadonlyArray<number>>;
    readonly footprintData?: StringTable<ReadonlyArray<HostFootprint | null>>;
    readonly bid?: ReadonlyArray<number>;
    readonly ask?: ReadonlyArray<number>;
    readonly securityLowerTfData?: StringTable<ReadonlyArray<ReadonlyArray<number>>>;
    readonly chartLeftVisibleBarTime?: IntegerInput | null;
    readonly chartRightVisibleBarTime?: IntegerInput | null;
    readonly upcomingEvents?: UpcomingEvents;
}

export interface Tick {
    readonly barIndex: IntegerInput;
    readonly open: number;
    readonly high: number;
    readonly low: number;
    readonly close: number;
    readonly volume: number;
    readonly time: IntegerInput;
    readonly tradingDay?: IntegerInput | null;
    readonly isBarClose: boolean;
}

export interface ExternalSourceLane {
    readonly source: ExternalSourceRef;
    readonly values: ReadonlyArray<number | null>;
}

export interface StrategyRunOverrides {
    readonly initialCapital?: number | null;
    readonly defaultQtyType?: "fixed" | "cash" | "percent_of_equity" | null;
    readonly defaultQtyValue?: number | null;
    readonly commissionType?: "percent" | "cash_per_contract" | "cash_per_order" | null;
    readonly commissionValue?: number | null;
    readonly slippage?: number | null;
    readonly pyramiding?: number | null;
    readonly backtestFillLimitsAssumption?: number | null;
    readonly processOrdersOnClose?: boolean | null;
    readonly closeEntriesRule?: "FIFO" | "ANY" | null;
    readonly calcOnEveryTick?: boolean | null;
    readonly calcOnOrderFills?: boolean | null;
    readonly calcOnEveryHistoryTick?: boolean | null;
    readonly currency?: string | null;
    readonly marginLong?: number | null;
    readonly marginShort?: number | null;
    readonly useBarMagnifier?: boolean | null;
    readonly fillOrdersOnStandardOhlc?: boolean | null;
    readonly calcBarsCount?: number | null;
}

/** Omit unused properties; Serde rejects a property set to JavaScript `undefined`. */
export interface RunOptions {
    readonly maxInstructionsPerBar?: IntegerInput;
    readonly maxInstructionsPerRun?: IntegerInput;
    readonly maxStringBytesPerRun?: IntegerInput;
    readonly maxVmBytesPerRun?: IntegerInput;
    readonly maxStackDepth?: IntegerInput;
    readonly maxBars?: IntegerInput | null;
    readonly realtime?: { readonly ticks: ReadonlyArray<Tick> } | null;
    readonly realtimeTrace?: boolean;
    readonly profile?: boolean;
    /** A native JavaScript Map keyed by the numeric id from Program.inputs. */
    readonly inputs?: Map<number, InputValue>;
    readonly externalSources?: Map<number, ExternalSourceLane>;
    readonly strategy?: StrategyRunOverrides;
    readonly maxCollectionElements?: IntegerInput;
}

export interface RenderingContract {
    readonly schemaVersion: number;
    readonly coordinateUnits: Readonly<Record<string, string>>;
    readonly drawingIdentity: string;
    readonly missingNumeric: string;
    readonly colorModel: {
        readonly rgb: { readonly type: "u8"; readonly range: readonly [0, 255] };
        readonly transparency: { readonly type: "f64"; readonly range: readonly [0, 100]; readonly wholeJson: "integer"; readonly fractionJson: "number" };
        readonly paintAlpha: { readonly bits: 8; readonly normalizationDecimalPlaces: 4; readonly rounding: "nearest-half-up" };
        readonly accessorResult: "float";
        readonly nativeTransparency: "proven-whole-or-reference";
    };
    readonly integerWire: { readonly domain: string; readonly safe: string; readonly unsafe: string; readonly presentation: string };
    readonly styleDefaults: DisplayStyle;
    readonly drawingFields: Readonly<Record<string, Readonly<Record<string, { readonly type: string; readonly default: unknown }>>>>;
    readonly cellFields: Readonly<Record<string, { readonly type: string; readonly default: unknown }>>;
    readonly drawingOptionDomains: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>>;
    readonly cellOptionDomains: Readonly<Record<string, Readonly<Record<string, string>>>>;
    readonly nominalScalarDomains: Readonly<Record<string, ReadonlyArray<string>>>;
    readonly dtoFields: Readonly<Record<string, ReadonlyArray<string>>>;
    readonly optionalDtoFields: Readonly<Record<string, ReadonlyArray<string>>>;
    readonly programHeader: { readonly magic: string; readonly il_version: number; readonly language_version: number; readonly runtime_abi_version: number };
    readonly taggedFields: Readonly<Record<string, Readonly<Record<string, ReadonlyArray<string>>>>>;
    readonly runtimeScalarQualifiers: ReadonlyArray<"Const" | "Input" | "Simple">;
    readonly constants: Readonly<Record<string, string>>;
    readonly bindingCalls: Readonly<Record<string, readonly [number, number]>>;
    readonly bindingFields: ReadonlyArray<string>;
    readonly bindingQualifiers: Readonly<Record<string, string>>;
    readonly colorRoleValueDomains: Readonly<Record<PlotColorRole, "float-or-na" | "color-or-na">>;
    readonly colorRolesByKind: Readonly<Record<string, ReadonlyArray<PlotColorRole>>>;
    readonly optionalStyleFields: ReadonlyArray<string>;
    readonly automaticColorDefaults: { readonly editable: boolean; readonly palette: ReadonlyArray<StyleColorPaletteEntry> };
    readonly outputColorDefaults: Readonly<Record<string, Readonly<Partial<Record<PlotColorRole, readonly [number, number, number, number]>>>>>;
    readonly enums: Readonly<Record<string, ReadonlyArray<string>>>;
    readonly programRuntimeAbi: { readonly default: number; readonly taInputBindings: number; readonly distanceScans: number };
}

export type DisplayKind =
| "plot"
| "plot_shape"
| "plot_char"
| "plot_arrow"
| "plot_candle"
| "plot_bar"
| "hline"
| "bgcolor"
| "barcolor";
export type PlotStyleKind =
| "line"
| "line_break"
| "step_line"
| "step_line_break"
| "step_line_diamond"
| "histogram"
| "cross"
| "area"
| "area_break"
| "columns"
| "circles";
export type PlotLineStyle = "solid" | "dotted" | "dashed";
export type PlotDisplay = "all" | "none" | "pane" | "data_window" | "price_scale" | "status_line" | "pane_price_scale" | "pane_status_line" | "price_scale_status_line" | "pane_price_scale_status_line" | "pane_data_window" | "price_scale_data_window" | "pane_price_scale_data_window" | "status_line_data_window" | "pane_status_line_data_window" | "price_scale_status_line_data_window" | "pane_price_scale_status_line_data_window" | "pine_screener" | "pane_pine_screener" | "price_scale_pine_screener" | "pane_price_scale_pine_screener" | "status_line_pine_screener" | "pane_status_line_pine_screener" | "price_scale_status_line_pine_screener" | "pane_price_scale_status_line_pine_screener" | "data_window_pine_screener" | "pane_data_window_pine_screener" | "price_scale_data_window_pine_screener" | "pane_price_scale_data_window_pine_screener" | "status_line_data_window_pine_screener" | "pane_status_line_data_window_pine_screener" | "price_scale_status_line_data_window_pine_screener";
export type OhlcField = "open" | "high" | "low" | "close";
export type MarkerLocation = "above_bar" | "below_bar" | "in_bar" | "top" | "bottom" | "absolute";
export type MarkerShape =
| "x_cross"
| "cross"
| "circle"
| "triangle_up"
| "triangle_down"
| "flag"
| "arrow_up"
| "arrow_down"
| "square"
| "diamond"
| "label_up"
| "label_down";
export type MarkerSize = "auto" | "tiny" | "small" | "normal" | "large" | "huge";

export interface UnsupportedVisualOption {
    readonly field: string;
    readonly reason: string;
}

export interface BoundStyleScalar {
    readonly field: string;
    readonly expression: InputActiveExpression;
}

/** Compiler-owned metadata. Runtime snapshots replace these with literals. */
export interface RuntimeStyleScalar {
    readonly field: string;
    readonly slot: number;
    readonly qualifier: "Const" | "Input" | "Simple";
}

/** Static arrow style provenance; dynamic does not imply a colorer lane. */
export type ArrowStaticColorOrigin = "omitted" | "constant" | "missing" | "dynamic";
export interface ArrowStaticRoleColor {
    readonly origin: ArrowStaticColorOrigin;
    readonly r: number;
    readonly g: number;
    readonly b: number;
    /** Exact transparency percentage. Static alpha is 1 - t / 100. */
    readonly t: number;
}
export interface ArrowStaticColors {
    readonly up: ArrowStaticRoleColor;
    readonly down: ArrowStaticRoleColor;
}
/** Public paint binding. False preserves the raw lane but uses static paint. */
export interface ArrowRuntimeColorers {
    readonly up: boolean;
    readonly down: boolean;
}
export interface OhlcBodyColor {
    readonly r: number;
    readonly g: number;
    readonly b: number;
    readonly t: number;
}
export interface OhlcBodyStyle {
    readonly staticColorPresent: boolean;
    readonly staticColor: OhlcBodyColor | null;
    readonly runtimeColorer: boolean;
}
export interface DisplayStyle {
    readonly sourceOrder?: number;
    readonly kind: DisplayKind;
    readonly plotStyle: PlotStyleKind;
    readonly lineStyle: PlotLineStyle;
    readonly lineWidth: number;
    readonly display: PlotDisplay;
    readonly histogramBase: number;
    readonly offset: number;
    readonly showLast: number | null;
    readonly forceOverlay: boolean;
    readonly trackPrice: boolean;
    readonly join: boolean;
    /** Continue fills across missing plot values; omitted means false. */
    readonly fillGaps?: boolean;
    /** Qualifier-derived fill paint registration; absent on non-fill outputs. */
    readonly fillColorMode?: FillColorMode;
    readonly plotColorMode?: PlotColorMode;
    readonly arrowStaticColors?: ArrowStaticColors;
    readonly arrowRuntimeColorers?: ArrowRuntimeColorers;
    readonly ohlcBodyStyle?: OhlcBodyStyle;
    readonly editable: boolean;
    readonly colorEditable?: boolean;
    readonly colorPalette?: ReadonlyArray<StyleColorPaletteEntry>;
    readonly format: string | null;
    readonly precision: number | null;
    readonly group: number | null;
    readonly ohlcField: OhlcField | null;
    readonly markerShape: MarkerShape | null;
    readonly markerLocation: MarkerLocation | null;
    readonly markerSize: MarkerSize | null;
    readonly character: string | null;
    readonly text: string | null;
    readonly minHeight: number | null;
    readonly maxHeight: number | null;
    readonly unsupported: ReadonlyArray<UnsupportedVisualOption>;
    readonly boundScalars?: ReadonlyArray<BoundStyleScalar>;
    readonly runtimeScalars?: ReadonlyArray<RuntimeStyleScalar>;
}

export type PlotColorRole = "color" | "up" | "down" | "wick" | "border" | "text" | "top_color" | "bottom_color" | "top_value" | "bottom_value";

export type FillColorMode = "fixed" | "series";
export type PlotColorMode = "fixed" | "series";

/** Serialized CSIL plot declaration retained by the compiler contract. */
export interface CsilPlot {
    readonly title: string | null;
    readonly style: DisplayStyle;
    /** Omitted when the plot declares no color argument. */
    readonly color_roles?: ReadonlyArray<PlotColorRole>;
}

/** Serialized color-only visual declaration retained by the compiler contract. */
export interface CsilVisual {
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly color_roles: ReadonlyArray<PlotColorRole>;
}

/** Serialized fill declaration; its endpoints identify plot slots. */
export interface CsilFill {
    readonly plot1: number;
    readonly plot2: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly color_roles: ReadonlyArray<PlotColorRole>;
}

/** Source-mapped HIR metadata for one numeric plot declaration. */
export interface PlotInfo {
    readonly slot: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    /** Omitted when the plot declares no color argument. */
    readonly color_roles?: ReadonlyArray<PlotColorRole>;
    readonly span: SourceSpan;
}

/** Source-mapped HIR metadata for one color-only chart visual. */
export interface VisualInfo {
    readonly slot: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly color_roles: ReadonlyArray<PlotColorRole>;
    readonly span: SourceSpan;
}

/** Source-mapped HIR metadata for one fill between two plot slots. */
export interface FillInfo {
    readonly slot: number;
    readonly plot1: number;
    readonly plot2: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly color_roles: ReadonlyArray<PlotColorRole>;
    readonly span: SourceSpan;
}

/** Per-kind drawing limits inherited from an indicator or strategy declaration. */
export interface DrawingCaps {
    readonly max_lines_count: number | null;
    readonly max_labels_count: number | null;
    readonly max_boxes_count: number | null;
    readonly max_polylines_count: number | null;
}

/** Const-folded presentation and history metadata from indicator(...). */
export interface IndicatorInfo {
    readonly title: string;
    readonly shorttitle: string | null;
    readonly format: string | null;
    readonly precision: number | null;
    readonly scale: string | null;
    readonly explicit_plot_zorder: boolean;
    readonly behind_chart: boolean;
    readonly max_bars_back: number | null;
    readonly max_lines_count: number | null;
    readonly max_labels_count: number | null;
    readonly max_boxes_count: number | null;
    readonly max_polylines_count: number | null;
    readonly calc_on_every_tick: boolean;
    readonly overlay: boolean;
    readonly span: SourceSpan;
}

/** Strategy declaration values serialized with a compiled CSIL program. */
export interface StrategyInfo {
    readonly title: string;
    readonly shorttitle: string;
    readonly overlay: boolean;
    readonly format: string;
    readonly precision: number | null;
    readonly scale: string | null;
    readonly max_bars_back: number | null;
    readonly initial_capital: number;
    readonly default_qty_type: string;
    readonly default_qty_value: number;
    readonly commission_type: string;
    readonly commission_value: number;
    readonly slippage: number;
    readonly pyramiding: number;
    readonly backtest_fill_limits_assumption: number;
    readonly process_orders_on_close: boolean;
    readonly close_entries_rule: string;
    readonly calc_on_every_tick: boolean;
    readonly calc_on_order_fills: boolean;
    readonly currency: string;
    readonly margin_long: number;
    readonly margin_short: number;
    readonly explicit_plot_zorder: boolean;
    readonly max_lines_count: number | null;
    readonly max_labels_count: number | null;
    readonly max_boxes_count: number | null;
    readonly max_polylines_count: number | null;
    readonly calc_bars_count: number;
    readonly risk_free_rate: number;
    readonly use_bar_magnifier: boolean;
    readonly fill_orders_on_standard_ohlc: boolean;
    readonly dynamic_requests: boolean;
    readonly behind_chart: boolean;
    readonly calc_on_every_history_tick: boolean;
    readonly alert_message: string;
    readonly span: SourceSpan;
}

/** Versioned metadata header carried by the serialized CSIL program. */
export interface ProgramMetadata {
    readonly rendering_contract_version?: number;
    readonly title: string | null;
    readonly indicator?: IndicatorInfo;
    readonly overlay: boolean;
    readonly strategy?: StrategyInfo;
    readonly drawing_caps?: DrawingCaps;
    readonly max_bars_back: number;
}

/** Compiler-internal specialization links emitted with the opaque CSIL program. */
export type TaInputTarget =
| { readonly Sma: { readonly slot: number } }
| { readonly Change: { readonly slot: number } }
| { readonly State: { readonly state: number; readonly param: number } };

export interface TaInputBinding {
    readonly input: number;
    readonly negated: boolean;
    readonly target: TaInputTarget;
}

export interface StyleColorPaletteEntry {
    readonly role: PlotColorRole;
    readonly source: { readonly kind: "constant"; readonly r: number; readonly g: number; readonly b: number; readonly t: number } | { readonly kind: "input"; readonly input: number };
    readonly resolvedColor?: string;
}

export interface PlotColorSeries {
    readonly role: PlotColorRole;
    readonly values: ReadonlyArray<PineValue>;
    /** Compiler palette entry indices, one per value; independent of RGBA. */
    readonly paletteIndices: ReadonlyArray<number | null>;
}

export interface PlotSeries {
    readonly slot: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly colors?: ReadonlyArray<PlotColorSeries>;
    readonly values: ReadonlyArray<PineValue>;
}

export interface VisualSeries {
    readonly slot: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly colors: ReadonlyArray<PlotColorSeries>;
}

export interface FillSeries {
    readonly slot: number;
    readonly plot1: number;
    readonly plot2: number;
    readonly title: string | null;
    readonly style: DisplayStyle;
    readonly colors: ReadonlyArray<PlotColorSeries>;
}

export interface PolyPoint {
    readonly index: PineValue;
    readonly time: PineValue;
    readonly price: PineValue;
}

export interface TableCell {
    readonly column: bigint;
    readonly row: bigint;
    readonly merged?: boolean;
    readonly merge?: readonly [bigint, bigint, bigint, bigint];
    readonly attrs: Readonly<Record<string, PineValue>>;
}

export interface DrawingObject {
    readonly kind: string;
    readonly id: number;
    readonly fields: Readonly<Record<string, PineValue>>;
    readonly cells?: ReadonlyArray<TableCell>;
    readonly points?: ReadonlyArray<PolyPoint>;
    readonly lineRefs?: readonly [number | null, number | null];
}

export interface Drawings {
    readonly lines?: ReadonlyArray<DrawingObject>;
    readonly labels?: ReadonlyArray<DrawingObject>;
    readonly boxes?: ReadonlyArray<DrawingObject>;
    readonly tables?: ReadonlyArray<DrawingObject>;
    readonly polylines?: ReadonlyArray<DrawingObject>;
    readonly linefills?: ReadonlyArray<DrawingObject>;
}

export type LogLevel = "info" | "warning" | "error";

export interface LogEntry {
    readonly level: LogLevel;
    readonly bar: number;
    readonly message: string;
}

export interface AlertEvent {
    readonly bar: number;
    readonly message: string;
    readonly freq: string;
}

export type RuntimeErrorKind =
| "invalid_ta_length"
| "malformed_market_data"
| "instruction_limit_exceeded"
| "run_instruction_limit_exceeded"
| "stack_overflow"
| "stack_underflow"
| "type_mismatch"
| "invalid_program"
| "collection_index_out_of_bounds"
| "string_index_out_of_bounds"
| "collection_limit_exceeded"
| "vm_memory_limit_exceeded"
| "string_limit_exceeded"
| "na_method_receiver"
| "na_field_access"
| "matrix_dimension_mismatch"
| "matrix_singular"
| "history_buffer_limit_exceeded"
| "security_timeframe_below_chart"
| "user_error"
| "unsupported";

export interface RuntimeError {
    readonly kind: RuntimeErrorKind;
    readonly message: string;
    readonly barIndex: number | null;
    readonly instructionOffset: number | null;
    readonly span: SourceSpan | null;
}

export interface StrategyTrade {
    readonly index?: number;
    readonly entryId: string;
    readonly entryBar: number;
    readonly entryPrice: number;
    readonly exitBar: number;
    readonly exitPrice: number;
    readonly qty: number;
    readonly comment?: string;
    readonly pnl: number;
    readonly cumulativePnl?: number;
    readonly entryNotional?: number;
    readonly sign: number;
    readonly commission: number;
    readonly maxRunup: number;
    readonly maxDrawdown: number;
    readonly exitId?: string;
    /** Exit order name for a `strategy.close` or `strategy.close_all` order without its own id. */
    readonly exitOrderName?: string;
    readonly entryComment?: string;
}

export interface StrategyPosition {
    readonly size: number;
    readonly avgPrice: number;
}

export interface StrategyReportTradeHighlight {
    readonly tradeIndex: number;
    readonly entryId: string;
    readonly sign: number;
    readonly pnl: number;
    readonly returnPercent?: number;
}

/** Trades whose profit lies outside the mean plus or minus three population standard deviations of realized profit. Fence values are absent when undefined. */
export interface StrategyReportOutliers {
    readonly count: number;
    readonly totalPnl: number;
    readonly lowerFence?: number;
    readonly upperFence?: number;
    readonly tradeIndices: ReadonlyArray<number>;
}

export interface StrategyReportScopeAggregate {
    readonly closedTrades: number;
    readonly openTrades: number;
    readonly winTrades: number;
    readonly lossTrades: number;
    readonly evenTrades: number;
    readonly netProfit: number;
    readonly openProfit: number;
    readonly grossProfit: number;
    readonly grossLoss: number;
    readonly commission: number;
    readonly returnPercentSum: number;
    readonly returnPercentCount: number;
    readonly winningReturnPercentSum: number;
    readonly winningReturnPercentCount: number;
    readonly losingReturnPercentSum: number;
    readonly losingReturnPercentCount: number;
    readonly barsHeldSum: bigint;
    readonly barsHeldCount: number;
    readonly winningBarsHeldSum: bigint;
    readonly winningBarsHeldCount: number;
    readonly losingBarsHeldSum: bigint;
    readonly losingBarsHeldCount: number;
    readonly favorableExcursionSum: number;
    readonly favorableExcursionCount: number;
    readonly favorableExcursionMax?: number;
    readonly favorableExcursionPercentSum: number;
    readonly favorableExcursionPercentCount: number;
    readonly favorableExcursionPercentMax?: number;
    readonly adverseExcursionSum: number;
    readonly adverseExcursionCount: number;
    readonly adverseExcursionMax?: number;
    readonly adverseExcursionPercentSum: number;
    readonly adverseExcursionPercentCount: number;
    readonly adverseExcursionPercentMax?: number;
    readonly largestWinningTrade?: StrategyReportTradeHighlight;
    readonly largestLosingTrade?: StrategyReportTradeHighlight;
    readonly outliers: StrategyReportOutliers;
}

export interface StrategyReportAggregates {
    readonly all: StrategyReportScopeAggregate;
    readonly long: StrategyReportScopeAggregate;
    readonly short: StrategyReportScopeAggregate;
}

export interface StrategyOutcome {
    readonly initialCapital: number;
    readonly trades: ReadonlyArray<StrategyTrade>;
    readonly firstRetainedTradeIndex?: number;
    readonly retainedTradePnlBaseline?: number;
    readonly firstEntryBar?: number;
    readonly firstEntryPrice?: number;
    readonly firstEntryAccountNotionalPerUnit?: number;
    readonly accountCurrency: string;
    readonly symbolCurrency: string;
    readonly currencyRates: ReadonlyArray<number | null>;
    readonly currencyConversionComplete: boolean;
    readonly position: StrategyPosition;
    readonly equity: ReadonlyArray<number>;
    readonly maxContractsHeld: number;
    readonly maxContractsHeldLong: number;
    readonly maxContractsHeldShort: number;
    readonly marginUsed: ReadonlyArray<number>;
    readonly maximumMarginUsed: number;
    readonly requiredAccountSize?: number;
    readonly reportAggregates?: StrategyReportAggregates;
    readonly marginCalls: number;
    readonly totalLiquidated: number;
    readonly largestLiquidation: number;
    readonly netProfit: number;
    readonly openProfit: number;
    readonly grossProfit: number;
    readonly grossLoss: number;
    readonly closedTrades: number;
    readonly winTrades: number;
    readonly lossTrades: number;
    readonly evenTrades: number;
    readonly avgTrade: number;
    readonly maxDrawdown: number;
    readonly maxDrawdownPercent?: number;
    readonly openEntryCommission?: number;
    readonly maxRunup: number;
}

export interface PlotTickSample {
    readonly tickOrdinal: number;
    readonly barIndex: number;
    readonly isBarClose: boolean;
    readonly values: ReadonlyArray<PineValue>;
}

export interface VmProfile {
    /** Adjacent instruction tails executed without a separate dispatch-loop iteration.
     * Logical counts and instruction units still include every instruction.
     * Absent in older runtime packages; treat absence as zero. */
    readonly combinedDispatchCount?: number;
    /** Per-PC skipped tails, parallel to count; sums to combinedDispatchCount.
     * Subtract from count to rank remaining physical dispatch work.
     * Absent in older runtime packages. */
    readonly combinedDispatchByPc?: ReadonlyArray<number>;
    readonly spanSource: ReadonlyArray<number>;
    readonly spanStart: ReadonlyArray<number>;
    readonly spanEnd: ReadonlyArray<number>;
    readonly count: ReadonlyArray<number>;
    readonly units: ReadonlyArray<number>;
    readonly flow: ReadonlyArray<number>;
}

/**
 * Fields marked with `?` may be omitted when empty or unavailable. Fields
 * typed with `| null` remain present and use null for an absent payload.
 */
export interface RunResult {
    readonly diagnostics: ReadonlyArray<Diagnostic>;
    readonly runtimeErrors: ReadonlyArray<RuntimeError>;
    readonly plots: ReadonlyArray<PlotSeries>;
    readonly visuals?: ReadonlyArray<VisualSeries>;
    readonly fills?: ReadonlyArray<FillSeries>;
    readonly barsExecuted: number;
    readonly realtimeTrace?: ReadonlyArray<PlotTickSample>;
    readonly drawings?: Drawings;
    readonly logs?: ReadonlyArray<LogEntry>;
    readonly alerts?: ReadonlyArray<AlertEvent>;
    readonly strategy?: StrategyOutcome;
    readonly compile: CompileResult | null;
    readonly runMs?: number;
    readonly profile?: VmProfile;
}

/** Owned numeric plot values; Pine `na` is represented by NaN. */
export type NumericPlotSeries = Omit<PlotSeries, "values" | "colors"> & {
    readonly values: Float64Array;
};

/** Complete strategy metadata with owned numeric equity and margin lanes. */
export type NumericStrategyOutcome = Omit<StrategyOutcome, "equity" | "marginUsed"> & {
    readonly equity: Float64Array;
    readonly marginUsed: Float64Array;
};

/** Explicit numeric projection; execution still computes all script effects. */
export type NumericRunResult = Omit<RunResult, "plots" | "strategy" | "visuals" | "fills" | "drawings"> & {
    readonly plots: ReadonlyArray<NumericPlotSeries>;
    readonly strategy?: NumericStrategyOutcome;
};

export type OutlineKind =
| "declaration"
| "import"
| "group"
| "input"
| "variable"
| "function"
| "local"
| "type"
| "field"
| "enum"
| "member"
| "plot"
| "alert"
| "strategy";

export interface OutlineNode {
    readonly label: string;
    readonly kind: OutlineKind;
    readonly detail: string | null;
    readonly line: number;
    readonly children: ReadonlyArray<OutlineNode>;
}

export type DocumentSymbolKind =
| "variable"
| "function"
| "parameter"
| "type"
| "field"
| "enum member"
| "method"
| "library alias";

export interface DocumentSymbol {
    readonly name: string;
    readonly kind: DocumentSymbolKind;
    readonly detail: string;
    readonly signature: string | null;
    readonly container: string | null;
    readonly line: number;
    readonly character: number;
    readonly endLine: number;
}

export interface SearchFile {
    readonly path: string;
    readonly content: string;
}

export interface SearchOptions {
    readonly caseSensitive: boolean;
    readonly smartCase?: boolean;
    readonly wholeWord: boolean;
    readonly isRegex: boolean;
    readonly maxResults: number;
}

export interface SearchMatch {
    readonly line: bigint;
    readonly lineText: string;
    readonly ranges: ReadonlyArray<readonly [startColumn: number, endColumn: number]>;
}

export interface FileMatches {
    readonly path: string;
    readonly matches: ReadonlyArray<SearchMatch>;
}

export interface SearchResults {
    readonly files: ReadonlyArray<FileMatches>;
    readonly hitLimit: boolean;
    readonly total: bigint;
}

export interface CsawModule {
    readonly wasm: Uint8Array;
    readonly abiVersion: number;
    readonly slotCount: number;
    readonly plotCount: number;
    readonly ring: number;
    readonly maxStack: number;
    readonly executionMode: "native" | "hosted";
    readonly nativeBlocker: string | null;
    readonly linksTa: boolean;
    readonly linksRuntime: boolean;
    readonly alertSites: number;
    readonly importsVm: boolean;
    readonly nativeHeap: boolean;
    readonly nativeHeapHot: boolean;
    /** Ordered Rust search kernels; their work is opaque to static host-site counts. */
    readonly distanceScanKernels: number;
    readonly vmHeapResidual: boolean;
    readonly importsInterpreter: boolean;
    /** A strategy chart module whose broker is the `AotHost`'s. */
    readonly hostBroker: boolean;
    /**
     * How many of the program's instructions the module leaves to its host:
     * the `host.vm` sites of a module that imports its host, and the calls a
     * linked module makes into the VM it carries.
     */
    readonly hostSites: number;
    /**
     * How many of those instructions are inside a loop. One outside every loop
     * runs at most once a bar; one inside may run on every iteration.
     */
    readonly hostSitesInLoops: number;
    /**
     * The module links the VM as its own host instead of importing
     * `host.vm` (`compileChartWasmProgram`). Its loader passes the request to
     * the module's `chartInit` export and reads the host's results through
     * `chartCommand`.
     */
    readonly linkedVm: boolean;
    readonly scratchCells: number;
    readonly sourceInputs: ReadonlyArray<number>;
    readonly styleSlots: ReadonlyArray<NativeStyleSlot>;
}

export interface NativeStyleSlot {
    readonly slot: number;
    readonly tag: number;
    readonly offset: number;
    readonly mask: number;
}

export interface NativeDisplayStyles {
    readonly plots: ReadonlyArray<DisplayStyle>;
    readonly visuals: ReadonlyArray<DisplayStyle>;
    readonly fills: ReadonlyArray<DisplayStyle>;
}

export interface UnsupportedCsawModule {
    readonly unsupported: string;
}

export type CsawCompileResult = CsawModule | UnsupportedCsawModule;

export interface StandaloneWasmOptions {
    readonly signal_plot?: IntegerInput | null;
    readonly module_type: "strategy" | "indicator";
    readonly signal_semantics?: "position-events" | "posture-events" | null;
    readonly max_collection_elements?: number | null;
    /** Compile only what can reach the designated plot. Defaults to `true`. */
    readonly signal_slice?: boolean | null;
}

export type StandaloneWasmRefusalCode =
| "StandaloneWasmNotStandalone"
| "StandaloneWasmSourceInputUnsupported"
| "StandaloneWasmNoDesignatedPlot"
| "StandaloneWasmAuditFailed"
| "StandaloneWasmStrategyFeatureUnsupported"
| "StandaloneWasmProgramUnsupported";

/**
 * `capability`: a declared limit of the compiler or of the requested build.
 * `internal`: not reachable for a program this compiler produced; for such a
 * program it is a compiler defect to report, not a script to change.
 */
export type StandaloneWasmRefusalClass = "capability" | "internal";

/**
 * Where a refusal points. `pc` is an instruction index in the program the
 * compiler examined, which with `signal_slice` may be the signal slice rather
 * than the supplied program; `input` is an input declaration id; `plot` is
 * the `signal_plot` the caller passed.
 */
export type StandaloneWasmRefusalSite =
| { readonly pc: number }
| { readonly input: number }
| { readonly plot: number };

export interface StandaloneWasmRefusal {
    readonly code: StandaloneWasmRefusalCode;
    readonly message: string;
    readonly imports?: ReadonlyArray<string>;
    /** What in the script the refusal is about, comma-separated: the strategy feature, or the Pine calls that need `host.vm`. */
    readonly feature?: string;
    /** Classify on this, never on `message`. `code` does not separate the two classes. */
    readonly class: StandaloneWasmRefusalClass;
    /** The compiler's name for the refusal, finer than `code` (`UnsupportedOpcode`, `TypeConflict`, ...). */
    readonly kind: string;
    /** Absent where the refusal has no single site or the compiler does not report one. */
    readonly site?: StandaloneWasmRefusalSite;
}

export interface StandaloneWasmModule {
    readonly wasm: Uint8Array;
    readonly moduleType: "strategy" | "indicator";
    readonly signalPlot: number | null;
    readonly moduleSha256: string;
}

export interface RefusedStandaloneWasmModule {
    readonly refused: StandaloneWasmRefusal;
}

export type StandaloneWasmCompileResult = StandaloneWasmModule | RefusedStandaloneWasmModule;

export interface VersionInfo {
    readonly compilerVersion: string;
    readonly ilVersion: number;
    readonly languageVersion: number;
    /** Rendering contract version: `renderingContract().schemaVersion` and the `rendering_contract_version` of every program this compiler emits. */
    readonly renderingContractVersion: number;
    /** The IANA Time Zone Database release timezone names are read with, e.g. `"2026e"`. */
    readonly tzdataVersion: string;
    readonly sourceRevision?: string;
}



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
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Why a `vm` status 6 was returned (the request must rerun on the
     * PineWASM interpreter); null when none.
     */
    abiMismatch(): string | null;
    /**
     * The recorded alert stream (drained; call once after `run`).
     */
    drainAlerts(): ReadonlyArray<AlertEvent>;
    /**
     * The final live drawings, serialized exactly as `runProgram` returns
     * them (call once after `run`).
     */
    drainDrawings(): Drawings | null;
    /**
     * The recorded `log.*` stream (drained; call once after `run`).
     */
    drainLogs(): ReadonlyArray<LogEntry>;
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
     */
    drainStrategy(status: number, bars_executed: number): StrategyOutcome | null;
    /**
     * Build from the program (its `ta_states` table), the run's market
     * data, the normalized run options, and the effective bar count
     * (without `bars`, the run's `maxBars` over the feed, as the
     * interpreter runs it). The options/bars arguments arrived with the
     * `host.vm` tier; older callers passing only (program, marketData)
     * still get a ta/pure host.
     */
    constructor(program: Program, market_data: MarketData, run_options?: RunOptions | null, bars?: number | null);
    /**
     * Evaluate a pure numeric function by PineWASM numeric-kernel id.
     *
     * Native artifacts no longer call this — they link the same
     * implementation instead — but it stays on the host object because the
     * interpreter-hosted tier and internal consistency checks both still
     * want a way to ask the engine for one value.
     */
    pure(func_id: number, a: number, b: number): number;
    /**
     * Re-arm this host for a fresh run over the same program, market data,
     * and options. Reset reuses the already-deserialized program, market
     * data, and options instead of reconstructing the host.
     */
    reset(): void;
    /**
     * Convert native fixed style cells through the engine's decoder and
     * snapshot conversion, including dynamic string handles.
     */
    resolveDisplayStyles(cells: BigInt64Array, visible_bars: number): NativeDisplayStyles;
    /**
     * The structured runtime error behind a `vm` status 5, as the wire
     * `RuntimeError` shape; null when none is pending.
     */
    takeError(): RuntimeError | null;
    /**
     * Execute `host.vm` site `site` on `bar`. `cells[0]` carries the
     * remaining budget in/out; `cells[1..]` the operands and result.
     * Returns 0 (ok), 5 (structured host error — read `takeError`), or
     * 6 (ABI mismatch — rerun the request on the interpreter).
     */
    vm(site: number, bar: number, cells: BigInt64Array): number;
}

/**
 * Immutable compiler-authored CSIL retained in its originating Wasm instance.
 * Inspect small declarations through the getters, or explicitly serialize the
 * entire program with `exportProgram()`. Handles cannot cross workers or Wasm
 * instances. Free them on eviction; prepared VMs own independent code.
 */
export class CompiledProgram {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Emit the native chart module from the exact retained compiler output.
     * No instruction program is serialized through JavaScript and re-imported.
     */
    compileChartWasm(): CsawCompileResult;
    /**
     * Use the same standalone planner, validation, emission and byte audit
     * as `compileStandaloneWasmProgram`, borrowing the retained CSIL.
     */
    compileStandaloneWasm(options: StandaloneWasmOptions): StandaloneWasmCompileResult;
    /**
     * Export the full versioned program only when inspection or transport
     * requires it. Mutating this copy never changes the retained program.
     */
    exportProgram(): Program;
    /**
     * Keep the ordinary prepared-VM validator and fresh-state run contract.
     * The clone is within Rust; no instruction crosses the JS boundary.
     */
    prepareVm(): PreparedProgram;
    readonly fills: ReadonlyArray<CsilFill>;
    readonly inputs: ReadonlyArray<InputDeclaration>;
    readonly metadata: ProgramMetadata;
    readonly plots: ReadonlyArray<CsilPlot>;
    readonly visuals: ReadonlyArray<CsilPlot>;
}

/**
 * Worker-owned persistent VM session. The generated JS class has a
 * `free()` method; hosts must call it when a script closes or a bounded
 * worker cache evicts the session.
 */
export class IncrementalSession {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Advance with an ordered array of realtime tick snapshots.
     */
    advance(ticks: ReadonlyArray<Tick>): RunResult;
    /**
     * Validate and install a compiled program, then execute the confirmed
     * prefix of bars exactly once.
     */
    constructor(program: Program, market_data: MarketData, run_options?: RunOptions | null);
    /**
     * Current result after history initialization or the latest advance.
     */
    result(): RunResult;
    readonly committedBars: number;
    readonly failed: boolean;
    readonly residentBars: number;
}

/**
 * Immutable owned market data for repeated program evaluations. The primary
 * dataset is limited to one million bars; optional host feeds use the normal
 * `MarketData` contract. Call `free()` when the campaign is finished.
 */
export class PreparedDataset {
    free(): void;
    [Symbol.dispose](): void;
    barCount(): number;
    constructor(columns: Float64Array, metadata: MarketData);
    /**
     * Owned primary-lane bytes only; excludes optional metadata and host feeds.
     */
    primaryBytes(): number;
}

/**
 * Immutable validated code held in Wasm. Call `free()` on eviction; each run
 * still creates fresh evaluation and broker state, including input overrides.
 */
export class PreparedProgram {
    free(): void;
    [Symbol.dispose](): void;
    constructor(program: Program);
    /**
     * Bulk input uses six contiguous f64 lanes: open/high/low/close/volume/time.
     * Metadata is a normal `MarketData` object with empty primary lanes. All
     * optional host feeds remain supported. Times must be safe integer ms.
     * `numeric_plots` explicitly omits visual/color/drawing output channels;
     * the full strategy report and diagnostics remain available. Numeric
     * output lanes are owned `Float64Array` values, independent of later memory grows.
     */
    runColumns(columns: Float64Array, metadata: MarketData, options: RunOptions | null | undefined, numeric_plots: boolean): RunResult | NumericRunResult;
    /**
     * Reuse immutable market data without copying it across the JS boundary.
     * Every evaluation still creates fresh runtime, input and broker state.
     */
    runDataset(data: PreparedDataset, options: RunOptions | null | undefined, numeric_plots: boolean): RunResult | NumericRunResult;
}

/**
 * The `{data, runOptions, bars}` JSON that a linked chart module's
 * `chartInit` reads. Pass the live `runOptions` object: its `Map`-backed
 * `inputs` and `externalSources` are encoded as objects here, which
 * `JSON.stringify` would turn into `{}`.
 */
export function chartRequestJson(data: MarketData, run_options: RunOptions | null | undefined, bars: number): string;

/**
 * Compile Pine Script® source. Returns the generated
 * `CompileResult` contract. Debug fields and `program` are always present on
 * that object and use `null` when their output was not requested or produced.
 */
export function compile(source: string, options?: CompileOptions | null): CompileResult;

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
 */
export function compileAndRun(source: string, market_data: MarketData, compile_options?: CompileOptions | null, run_options?: RunOptions | null): RunResult;

/**
 * Compile against a set of importable libraries and, on success, execute —
 * the library-linking counterpart of `compileAndRun`. `libraries` follows
 * `compileWithLibraries` (an array of `[importPath, source]` pairs);
 * `market_data` and `run_options` follow `compileAndRun`. Returns a
 * `RunResult`; diagnostics attribute to sources via `span.source` (0 = main
 * buffer, `i + 1` = `libraries[i]`).
 */
export function compileAndRunWithLibraries(source: string, libraries: Libraries | null | undefined, market_data: MarketData, compile_options?: CompileOptions | null, run_options?: RunOptions | null): RunResult;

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
 */
export function compileChartWasmProgram(program: Program): CsawCompileResult;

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
 */
export function compileProgramToWasm(program: Program): CsawCompileResult;

/**
 * Compile source and retain its CSIL in this Wasm instance. The result has
 * the usual diagnostics, timings and requested debug fields; `program` is an
 * immutable `CompiledProgram` handle rather than serialized CSIL. Libraries
 * have exactly the same limits and resolution rules as `compileWithLibraries`.
 * Call the handle's `free()` when it is no longer needed.
 */
export function compileResident(source: string, libraries: Libraries | null | undefined, options?: CompileOptions | null): ResidentCompileResult;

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
 */
export function compileStandaloneWasmProgram(program: Program, options: StandaloneWasmOptions): StandaloneWasmCompileResult;

/**
 * Compile Pine Script® source with a set of importable libraries.
 * `libraries` is an array of `[importPath, source]` pairs, where `importPath`
 * is `Owner/Name/Version`; each `import` in `source` resolves against
 * this map **only** (no network). Returns a `CompileResult` (the same shape
 * as `compile`). An `import` whose path is absent from the map is an
 * unresolved-import diagnostic (`E0243`).
 */
export function compileWithLibraries(source: string, libraries: Libraries | null | undefined, options?: CompileOptions | null): CompileResult;

/**
 * Versioned capability discovery; old bundles do not expose this export.
 */
export function languageCapabilities(): LanguageCapabilities;

/**
 * Query the explicit in-memory document set. Does not access the filesystem
 * or any host application state.
 */
export function languageQuery(request: LanguageQueryRequest): LanguageQueryResponse;

/**
 * Hierarchical program outline from the AST (`crates/pinewasm_lsp`
 * outline.rs): declaration, imports, inputs grouped by their `group=`
 * titles, variables, functions with locals, types, and the plot/alert/
 * strategy output surface. Parse-tolerant; zero-based lines. Sources larger
 * than 1 MiB reject before indexing or parsing.
 */
export function outline(source: string): ReadonlyArray<OutlineNode>;

/**
 * Machine-readable rendering domains generated from Rust's Serde models.
 * Its integers, including `schemaVersion`, are JavaScript numbers.
 */
export function renderingContract(): RenderingContract;

/**
 * Execute an already-compiled program (`CompileResult.program`, previously
 * returned by `compile`/`compileAndRun`) against fresh market data /
 * run options WITHOUT recompiling — CSIL is a durable, versioned artifact,
 * and this is its cached-rerun entry point (input-override changes route
 * here). The program is re-validated before execution; a tampered or
 * version-skewed program yields a structured `InvalidProgram` runtime error
 * in the returned `RunResult`, never a panic.
 */
export function runProgram(program: Program, market_data: MarketData, run_options?: RunOptions | null): RunResult;

/**
 * Find-in-files over in-memory sources, powered by ripgrep's regex engine
 * (`grep-regex`; see `crates/pinewasm_search`). `files` is
 * `[{ path, content }]`, `options` is `{ caseSensitive, smartCase,
 * wholeWord, isRegex, maxResults }`; returns `{ files: [{ path, matches:
 * [{ line, lineText, ranges: [[startCol, endCol]] }] }], hitLimit, total }`
 * with zero-based lines and UTF-16 columns. Invalid patterns reject.
 */
export function searchFiles(files: ReadonlyArray<SearchFile>, query: string, options: SearchOptions): SearchResults;

/**
 * Install the panic hook so an unexpected Rust panic surfaces as a
 * readable JavaScript stack trace instead of an opaque
 * `unreachable` trap.
 */
export function start(): void;

/**
 * Parse-only document symbols for the Outline view. Error-tolerant: a source
 * that no longer compiles still yields the symbols its parse tree carries.
 * Sources larger than 1 MiB reject before indexing or parsing.
 */
export function symbols(source: string): ReadonlyArray<DocumentSymbol>;

/**
 * Compiler/CSIL/language/rendering-contract version info:
 * `{ compilerVersion, ilVersion, languageVersion, renderingContractVersion, tzdataVersion, sourceRevision? }`.
 */
export function version(): VersionInfo;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_aothost_free: (a: number, b: number) => void;
    readonly __wbg_compiledprogram_free: (a: number, b: number) => void;
    readonly __wbg_incrementalsession_free: (a: number, b: number) => void;
    readonly __wbg_prepareddataset_free: (a: number, b: number) => void;
    readonly __wbg_preparedprogram_free: (a: number, b: number) => void;
    readonly aothost_abiMismatch: (a: number) => any;
    readonly aothost_drainAlerts: (a: number) => [number, number, number];
    readonly aothost_drainDrawings: (a: number) => [number, number, number];
    readonly aothost_drainLogs: (a: number) => [number, number, number];
    readonly aothost_drainStrategy: (a: number, b: number, c: number) => [number, number, number];
    readonly aothost_new: (a: any, b: any, c: any, d: number) => [number, number, number];
    readonly aothost_pure: (a: number, b: number, c: number, d: number) => number;
    readonly aothost_reset: (a: number) => void;
    readonly aothost_resolveDisplayStyles: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly aothost_takeError: (a: number) => [number, number, number];
    readonly aothost_vm: (a: number, b: number, c: number, d: number, e: number, f: any) => number;
    readonly chartRequestJson: (a: any, b: any, c: number) => [number, number, number, number];
    readonly compile: (a: number, b: number, c: any) => [number, number, number];
    readonly compileAndRun: (a: number, b: number, c: any, d: any, e: any) => [number, number, number];
    readonly compileAndRunWithLibraries: (a: number, b: number, c: any, d: any, e: any, f: any) => [number, number, number];
    readonly compileChartWasmProgram: (a: any) => [number, number, number];
    readonly compileProgramToWasm: (a: any) => [number, number, number];
    readonly compileResident: (a: number, b: number, c: any, d: any) => [number, number, number];
    readonly compileStandaloneWasmProgram: (a: any, b: any) => [number, number, number];
    readonly compileWithLibraries: (a: number, b: number, c: any, d: any) => [number, number, number];
    readonly compiledprogram_compileChartWasm: (a: number) => [number, number, number];
    readonly compiledprogram_compileStandaloneWasm: (a: number, b: any) => [number, number, number];
    readonly compiledprogram_exportProgram: (a: number) => [number, number, number];
    readonly compiledprogram_fills: (a: number) => [number, number, number];
    readonly compiledprogram_inputs: (a: number) => [number, number, number];
    readonly compiledprogram_metadata: (a: number) => [number, number, number];
    readonly compiledprogram_plots: (a: number) => [number, number, number];
    readonly compiledprogram_prepareVm: (a: number) => [number, number, number];
    readonly compiledprogram_visuals: (a: number) => [number, number, number];
    readonly incrementalsession_advance: (a: number, b: any) => [number, number, number];
    readonly incrementalsession_committedBars: (a: number) => number;
    readonly incrementalsession_failed: (a: number) => number;
    readonly incrementalsession_new: (a: any, b: any, c: any) => [number, number, number];
    readonly incrementalsession_residentBars: (a: number) => number;
    readonly incrementalsession_result: (a: number) => [number, number, number];
    readonly languageCapabilities: () => [number, number, number];
    readonly languageQuery: (a: any) => [number, number, number];
    readonly outline: (a: number, b: number) => [number, number, number];
    readonly prepareddataset_barCount: (a: number) => number;
    readonly prepareddataset_new: (a: number, b: number, c: any) => [number, number, number];
    readonly prepareddataset_primaryBytes: (a: number) => number;
    readonly preparedprogram_new: (a: any) => [number, number, number];
    readonly preparedprogram_runColumns: (a: number, b: number, c: number, d: any, e: any, f: number) => [number, number, number];
    readonly preparedprogram_runDataset: (a: number, b: number, c: any, d: number) => [number, number, number];
    readonly renderingContract: () => [number, number, number];
    readonly runProgram: (a: any, b: any, c: any) => [number, number, number];
    readonly searchFiles: (a: any, b: any, c: any) => [number, number, number];
    readonly start: () => void;
    readonly symbols: (a: number, b: number) => [number, number, number];
    readonly version: () => [number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
