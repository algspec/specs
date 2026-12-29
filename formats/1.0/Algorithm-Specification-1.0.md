# Algorithm Specification 1.0

**AlgSpec • Proposed interchange format • December 2026**

This document defines the complete 1.0 file vocabulary and validation rules. It is a proposed first edition for algspec.org. It does not imply adoption by any outside standards body.

An AlgSpec describes one reusable computational method or one closely coupled family of operations. It gives a developer enough information to choose the method, reproduce it, predict practical tradeoffs and challenge the result. The same file supplies a catalog record, a human reference and selectively retrievable input to a coding agent.

## 1. Reading the standard

Sections 2–9 define conformance. Section 10 gives implementation guidance. Section 11 supplies validator test cases. The final appendix contains a complete instance. “Must” denotes a requirement, “should” a recommendation. Examples never introduce new requirements.

Three results must remain distinct.

- **File validity** is an offline, deterministic decision covering syntax, field rules and local consistency. A draft must pass the same rules as a reviewed release.
- **Catalog eligibility** adds uniqueness across releases, resolution of links and editorial checks. An offline validator reports external checks as unverified.
- **Algorithm quality** requires human judgment and implementation evidence. A parseable cost expression, performance claim or proof sketch can still be false.

The file is self-contained. Reading referenced publications, downloading code or resolving other entries must never be necessary to parse or validate a file. A dependency link cannot substitute for a missing essential step. Product architecture, deployment instructions, prompt templates and executable build hooks are outside this format.

## 2. Encoding and common types

Use one UTF-8 file without a byte order mark, conforming to [TOML 1.0.0](https://toml.io/en/v1.0.0). Reject malformed UTF-8, TOML syntax errors, duplicate keys and redefinitions. Validate the resulting data model. Equivalent legal TOML spellings have identical meaning, including arrays of inline tables. Order of table keys, comments and source whitespace have no effect. Preserve array order. The recommended filename is the ID plus .toml. A different filename is a warning only.

Every record is closed. Reject unknown keys at every level, including arbitrary extension tables. Field names, IDs and enum strings are case-sensitive. Every key is required exactly once unless marked O or C. **R** means required, **O** optional, **C** conditional under the stated rule. A conditional field is forbidden when its condition is false unless explicitly allowed. Within optional records the same rules apply to each present record. Omission means unspecified. Empty strings, empty tables as substitutes for values, null sentinels and type coercion are prohibited.

| Type | Exact acceptance rule |
|---|---|
| Text | TOML string containing at least one character other than ASCII space, tab, CR or LF. No ASCII control characters except tab, CR and LF. Reject DEL. May contain Markdown, equations or pseudocode. |
| Line | Text with no tab, CR, LF or leading or trailing ASCII space. |
| ID | Line of 1–64 ASCII characters matching the entire expression `[a-z][a-z0-9]*(-[a-z0-9]+)*`. |
| Version | Line of three dot-separated decimal integers, each 0–2147483647, no leading zeros except zero itself. No prefix, suffix or build label. |
| Date | Quoted Line matching four ASCII digits, hyphen, two digits, hyphen, two digits. Require a valid Gregorian date in years 0001–9999. TOML native dates are invalid. |
| Int | TOML integer in signed 64-bit range. A boolean is never an integer. |
| Num | Int or finite TOML binary64 float. Reject NaN and infinities. Compare actual numeric values without rounding integers to binary64. |
| Flag | TOML boolean, true or false. |
| Enum | Line exactly equal to one listed literal. Commas in lists below separate choices. |
| T[] | Nonempty TOML array of the stated scalar type with no duplicates after TOML decoding. Compare strings by exact Unicode scalar sequence without normalization. |
| Records | Nonempty array of tables. Item requirements are defined under the corresponding heading. |
| JSON | Text containing exactly one JSON value under the restricted fixture rules in §8. |

All string subtypes inherit Text restrictions. Lengths count Unicode scalar values. No defaulting or trimming is implied. No optional array can be present and empty. No native TOML time or date type occurs anywhere. There is no implicit conversion from a string to a number.

### Root inventory

| Root key | Presence | Type and cardinality |
|---|---|---|
| spec | R | Table, one |
| classification | R | Table, one |
| assessment | R | Table, one |
| relations | O | Records, one or more if present, conditional minimum in §4 |
| contract | R | Table, one |
| parameters | O | Records |
| method | R | Table, one |
| invariants | R | Records |
| operations | R | Records |
| complexity | R | Table, one |
| costs | R | Records, one per operation |
| performance | R | Records, at least one per operation |
| observations | C | Records, required for measured scenarios, also allowed for estimates under §7 |
| checks | R | Records |
| cases | O | Records |
| sources | O | Records, required by source references |
| reviews | C | Records, governed by status in §9 |

All arrays of records with an id field require unique IDs within that array. IDs in different arrays may coincide. References always target a named array and must resolve exactly once. No ordering constraints apply to references.

## 3. Identity and discovery

### [spec]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| format | R | Enum | 1.0 only, quoted. Dispatch on this string before validating the version-specific schema. |
| id | R | ID | Permanent catalog key for the method or variant. |
| version | R | Version | Release of this entry, independent of format. |
| title | R | Line | 1–160 characters. Human-readable method name. |
| summary | R | Line | 1–400 characters. State the problem and distinguishing feature. |
| status | R | Enum | draft, reviewed, reproduced, withdrawn |
| language | R | Line | Two or three lowercase ASCII letters, optionally followed by a hyphen and two uppercase ASCII letters. Syntax only, e.g. en or pt-BR. |
| updated | R | Date | Date of this revision. |
| authors | R | Line[] | Named people, teams or organizations accountable for this entry. |
| license | R | Line | One catalog license label matching `[A-Za-z0-9][A-Za-z0-9.+-]{0,95}` in full. Syntax does not establish permissions. |
| origin | R | Text | Original derivation, attribution or summary of how the variant was obtained. |
| maintainers | O | Line[] | Current contacts by public name or handle. |
| change | O | Text | Changes since the preceding release and their impact. |
| withdrawal | C | Text | Required only for withdrawn. Explain the defect and recommended action. |

### [classification]

Discovery dimensions are independent. A streaming algorithm may be randomized, approximate and parallel at the same time. Arrays are sets for filtering, with the first element preferred for display. Free ID vocabularies allow new research areas without changing the format. Catalog editors may recommend synonyms. A new free ID is never a format error.

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| kind | R | Enum | algorithm, data-structure, algorithm-family, computational-protocol |
| domains | R | ID[] | Open. Application fields such as information-retrieval, databases, robotics. |
| tasks | R | ID[] | Open. Problems such as membership, sorting, scheduling. |
| techniques | R | ID[] | Open. Mechanisms such as dynamic-programming, hashing, branch-and-bound. |
| inputs | R | ID[] | Open. Data shapes or types such as graph, stream, sequence, matrix. |
| access | R | Enum[] | sequential, random-access, streaming, external-memory, distributed, in-memory |
| execution | R | Enum[] | serial, parallel, concurrent, distributed, simd, gpu |
| properties | R | Enum[] | deterministic, randomized, exact, approximate, online, offline, stable, unstable, in-place, out-of-place, persistent, mutable, immutable, incremental, adaptive |
| aliases | O | Line[] | Alternative names and abbreviations. |
| tags | O | ID[] | Additional search facets. |
| resources | O | Enum[] | cpu, memory, bandwidth, storage, network, energy, latency |
| maturity | O | Enum | experimental, established, historical, unknown. Describes method adoption separately from review status. |

Require exactly one of deterministic and randomized. Use randomized when the defined method relies on random choices, even if a fixed seed permits replay. At most one member of each pair may appear together — exact/approximate, online/offline, stable/unstable, in-place/out-of-place, mutable/immutable. Omit an irrelevant pair. Exactness concerns the answer. A randomized algorithm can be exact. Classify the specified variant only. Create separate entries for incompatible guarantees.

## 4. Qualitative selection and evolution

### [assessment]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| applications | R | Text[] | Recommended applications with the workload characteristic that favors the method. |
| avoid | R | Text[] | Conditions where a different approach is preferable. |
| strengths | R | Text[] | Practical advantages over plausible alternatives. |
| drawbacks | R | Text[] | Known costs or limitations even when implemented correctly. |
| implementation | R | Enum | trivial, easy, moderate, hard, expert. Apply the anchors below. |
| difficulty_reason | R | Text | Hardest implementation task, prerequisites and likely source of defects. |
| failure_modes | R | Text[] | How misuse or implementation mistakes appear to a caller. |
| supersession | R | Enum | unknown, none-known, partial, general |
| selection_advice | O | Text | Decision rule, crossover conditions or library recommendation. |
| prerequisites | O | ID[] | Open skill labels such as memory-ordering or floating-point. |
| maintenance | O | Enum | low, moderate, high, unknown |
| portability | O | Text | Platform assumptions, dependencies and likely porting hazards. |

Rate a correct baseline implementation by an experienced generalist. **Trivial** means a direct expression or loop with no coupled state. **Easy** involves simple local state and ordinary boundary handling. **Moderate** requires coordinated invariants or subtle edge cases. **Hard** requires difficult balancing, numerical reasoning or recovery behavior. **Expert** requires specialist knowledge to establish correctness, such as a concurrent memory-ordering argument. Use the highest applicable level. Assess optimized versions separately in method.optimizations.

Unknown means the history was not established. None-known means the author investigated and found no successor. Partial means a newer method is preferred for named workloads. General means it is preferred across the entry’s ordinary target workloads. A newer publication alone does not establish supersession.

### [[relations]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| kind | R | Enum | superseded-by, supersedes, alternative, variant-of, component-of, uses |
| target | R | Line | Canonical human name, even if absent from the catalog. |
| entry | O | ID | External catalog entry, different from spec.id. |
| version | O | Version | Exact target release. Allowed only with entry. |
| reason | R | Text | Technical difference and tradeoff. |
| conditions | C | Text | Required for superseded-by and supersedes. Optional for all others. Describe workloads and remaining exceptions. |
| sources | O | ID[] | References to sources.id. |

Require at least one superseded-by record for partial or general and zero for unknown or none-known. An entry describing the older method points **to** its replacement using superseded-by. Multiple successors are allowed. Reject duplicate (kind, target) pairs. An optional entry link can remain unresolved offline. In a catalog, resolve it and the specified version if present. Reject cycles in the combined supersession graph after orienting edges from older to newer. Ignore relations without catalog IDs for that graph.

## 5. Behavior and method

### [contract]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| inputs | R | Text | Input domains, representation-independent types, units and ordering. |
| outputs | R | Text | Result domain, tie policy, ordering and permitted nondeterminism. |
| preconditions | R | Text[] | Caller obligations. Use the single string “none” when unconditional. |
| postconditions | R | Text[] | Observable guarantees including mutation and ownership. |
| errors | R | Text[] | Invalid inputs, exhaustion, failure signals and state after failure. Single “none” allowed. |
| edge_cases | R | Text[] | Boundary behavior including emptiness and overflow where applicable. |
| freedom | R | Text[] | Decisions left to implementers. Single “none” allowed. |
| randomness | C | Text | Required exactly when randomized. Describe distributions and independence assumptions. |
| accuracy | C | Text | Required exactly when approximate. State error semantics and assumptions. |
| concurrency | C | Text | Required when execution includes concurrent, distributed or parallel. Optional otherwise. State ordering, visibility and progress assumptions. |
| persistence | C | Text | Required when properties includes persistent. Optional otherwise. Describe lifetime and preservation of older versions. |

The literal lowercase string “none” may occur in the three designated arrays only as their sole value. This rule applies to those fields only. Structured parameters supplement the prose. List each independently tunable scalar setting. The prose must also explain interactions that bounds cannot encode.

### [[parameters]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Parameter name. |
| type | R | Enum | integer, real, boolean, choice, string |
| meaning | R | Text | Purpose, units and effect of tuning. |
| min | O | Int or Num | Integer requires Int, real accepts Num. Forbidden for other types. Inclusive unless min_open. |
| max | O | Int or Num | Same rule as min. |
| min_open | O | Flag | Allowed only with min. True excludes the endpoint. Omitted means false. |
| max_open | O | Flag | Allowed only with max. True excludes the endpoint. Omitted means false. |
| choices | C | Line[] | Required only for choice. At least two values. |
| default | O | Variable | integer → Int, real → Num, boolean → Flag, choice → listed Line, string → Text. Must satisfy bounds. |
| guidance | O | Text | Recommended selection strategy. |

Reject reversed or empty intervals. For integer parameters intersect with the signed 64-bit domain and adjust open endpoints mathematically before testing emptiness. For real parameters test interval emptiness over the mathematical reals. Equal bounds require both ends closed. An omitted default makes no claim about a default value.

### [method]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| state | R | Text | Logical representation and initialization. State explicitly if stateless. |
| steps | R | Text | Complete language-independent procedure or pseudocode, including essential order. |
| correctness | R | Text | Invariant argument, termination or progress and connection to the contract. |
| pitfalls | R | Text[] | Specific mistakes and how to prevent them. |
| optimizations | O | Text[] | Optional changes with validity conditions, benefits and costs. |
| implementation_notes | O | Text[] | Portability, data layout and language-specific advice. |
| example | O | Text | Worked trace or diagram. |

### [[invariants]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Local invariant identifier. |
| statement | R | Text | Property that must hold, including a mathematical relation for a stateless method. |
| when | R | Text | Point at which it holds, such as an iteration boundary or completed operation. |

### [[operations]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Local operation identifier. |
| behavior | R | Text | Semantics and connection to the steps. |
| invariants | R | ID[] | References to invariants.id. |
| steps | O | Text | Operation-specific elaboration. |
| errors | O | Text[] | Operation-specific failure rules consistent with the contract. |

Require every invariant to be referenced by at least one operation. A single procedure needs one operation. A data structure needs one per externally specified action. Internal helpers need no independent records.

## 6. Theoretical cost

### [complexity]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| symbols | R | Line[] | Variable definitions, one per line. Use “constant” alone if no variables. |
| model | R | Text | Unit-cost assumptions and relevant costs such as I/O or comparisons. |
| space | R | Text | Peak storage bound, including what is excluded. |
| reason | R | Text | Derivation of time and space claims or why a bound is unknown. |

### [[costs]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| operation | R | ID | References operations.id, unique in costs. |
| worst | R | Line | Worst-case time bound or literal unknown or unbounded. |
| typical | R | Text | Expected behavior with assumptions, or explain why no typical case is meaningful. |
| best | O | Line | Best-case bound. |
| expected | O | Text | Expected cost and probability model. |
| amortized | O | Text | Bound over sequences and assumptions about the initial state. |
| auxiliary | O | Text | Additional working memory for this operation. |
| io | O | Text | Transfers, messages or external accesses with the relevant model. |

The set of cost operation IDs must equal the set of operation IDs. Expressions are explanatory strings. A validator must not infer that an expression is valid mathematics, or sort time bounds lexicographically. The phrase “constant” in symbols is reserved for a singleton array.

## 7. Real-world performance

**Every operation requires a practical assessment.** An asymptotic bound repeated in the expectation field fails editorial review. The assessment must help a reader predict what happens on an actual class of machines and inputs. Include a representative workload and explain what changes when the input distribution, size or hardware changes. Add separate scenarios when a single description hides materially different behavior.

No timing measurement is required for an unimplemented algorithm. An honest, reasoned prediction is acceptable. Unsupported numeric throughput and universal speedup claims are unacceptable. Neither evidence type nor numeric precision implies quality by itself.

### [[performance]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Scenario key. |
| operation | R | ID | References operations.id. Repetition across scenarios is allowed. |
| basis | R | Enum | measured, published, analytical, judgment |
| workload | R | Text | Input size, distribution, operation mix, parameter settings and relevant data locality. |
| environment | R | Text | Target hardware class, storage, degree of parallelism and implementation assumptions. For observations give actual conditions, identifying missing published details. |
| expectation | R | Text | Expected practical result including responsiveness, resource use or scaling in this setting. |
| bottlenecks | R | Text[] | Limiting factors such as branch misses, network round trips, allocation or contention. |
| sensitivity | R | Text | Explain which changes improve or degrade the result and where it can break down. |
| comparison | R | Text | Compare against a named method or concrete baseline under the same assumptions. If unavailable explain why. |
| evidence | R | Text | Derivation, measurement rationale, source locator or engineering reasoning. |
| limitations | R | Text | Uncertainty, missing evidence and limits on extrapolation. |
| sources | C | ID[] | Required for published. Optional otherwise. References sources.id. |
| implementation | C | Line | Required for measured. Optional otherwise. Identify implementation revision and build. |
| protocol | C | Text | Required for measured. Optional otherwise. Explain setup, warmup, sampling, timed region and reproduction procedure. |
| runs | C | Int | Required for measured, optional for published, forbidden otherwise. Range 1–9223372036854775807. Independent runs. |
| date | C | Date | Required for measured, optional for published, forbidden otherwise. Must not exceed spec.updated. |

Measured means direct empirical observations by the submitter. Published means third-party empirical observations with a traceable reference. Analytical means a derived practical estimate with assumptions and a calculation. Judgment means a qualitative engineering prediction. Separate scenarios when combining evidence classes. For example, report measured runtime and an extrapolation to a larger dataset under different IDs.

### [[observations]]

One or more observations are required per measured or published scenario and optional per analytical scenario. Judgment scenarios prohibit observations. The entire array may be omitted exactly when no observations are supplied and none required. Every observation inherits its scenario’s basis, environment and workload. A range is a reported interval whose interpretation must be explained in scope.

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| scenario | R | ID | References performance.id. |
| metric | R | Enum | latency, throughput, memory, storage, bandwidth, speedup, energy, error-rate, allocations |
| unit | R | Enum | Must match the metric table below. |
| statistic | R | Enum | single, mean, median, p90, p95, p99, minimum, maximum, capacity, range |
| value | C | Num | Required unless statistic is range. |
| low | C | Num | Required only for range. Lower inclusive endpoint. |
| high | C | Num | Required only for range. Upper inclusive endpoint, at least low. |
| scope | R | Text | Specify denominator, inclusions, sample population and baseline for a ratio. |
| samples | O | Int | Positive number of observations summarized, distinct from independent runs. |

| Metric | Allowed units |
|---|---|
| latency | ns, us, ms, s |
| throughput | ops/s, items/s, bytes/s |
| memory, storage | bytes, bytes/item |
| bandwidth | bytes/s |
| speedup | ratio |
| energy | J, J/op |
| error-rate | fraction |
| allocations | count, count/op |

Apply the following rules to each scalar and both endpoints. Numbers must be nonnegative. Speedup must be positive and denotes baseline elapsed time divided by candidate elapsed time for equal work. Error fractions must lie in [0,1]. Capacity is allowed only for memory or storage. Median and percentile statistics require samples ≥ 2. Single permits only samples = 1 if provided. Reject duplicate tuples of scenario, metric, unit, statistic and scope. A validator must not convert a range into a confidence interval or interpret zero as “unknown”.

For a measured example, consider adding a latency observation with statistic p99. The validator must find the scenario, its implementation, protocol, runs, date and at least two samples in the observation. A reviewer should still question a p99 based on a tiny sample, check how cold starts were handled and look for workload bias. Structural validity establishes none of that.

## 8. Verification and provenance

### [[checks]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Local check identifier. |
| operations | R | ID[] | References operations.id. |
| kind | R | Enum | example, property, differential, statistical, numerical, concurrency, recovery, benchmark, review |
| procedure | R | Text | Reproducible steps including generation and setup. |
| acceptance | R | Text | Explicit pass condition or tolerance. |
| invariants | O | ID[] | References invariants.id. |
| cases | C | ID[] | Required for example, optional otherwise. References cases.id. Each referenced case must concern an operation listed by the check. |
| seed | O | Int | Nonnegative replay seed. Describe the generator separately in procedure. |

For every operation require at least one check of a kind other than review or benchmark. At file level require a statistical check for randomized, a statistical or numerical check for approximate, and a concurrency check whenever contract.concurrency is mandatory. The same check may discharge several rules. A check describes a test. It does not claim the test passed.

### [[cases]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Case key. |
| operation | R | ID | References operations.id. |
| input | R | JSON | Input or ordered operation trace as one JSON value. |
| expected | C | JSON | Required exactly when error is absent. |
| error | C | ID | Required exactly when expected is absent. Portable error category. |
| note | O | Text | Reason for the case or encoding details. |

Use JSON embedded as a TOML string for portable fixtures. Accept the [JSON grammar](https://www.rfc-editor.org/rfc/rfc8259) with no comments, duplicate decoded object keys, trailing commas, unpaired surrogate escapes or extra values. JSON null is an explicit data value inside a fixture only. Integer tokens must lie between −9007199254740991 and 9007199254740991 inclusive. Fractional or exponent tokens must convert to finite binary64. Encode larger exact integers or exact decimals as strings and document the interpretation. Compare objects by keys, arrays in order, strings by decoded scalar values and numbers by numeric equality. Booleans are distinct from numbers. Use checks for nonunique acceptable outputs or tolerances. The validator parses fixtures and checks references. Running them requires an adapter and lies outside file validation.

### [[sources]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Local citation identifier. |
| kind | R | Enum | paper, book, standard, software, dataset, benchmark, article, other |
| title | R | Line | Human-readable citation title. |
| locator | R | Line | Retrieval information such as DOI, URL, ISBN plus chapter or repository revision. No network lookup required. |
| authors | O | Line[] | Creators. |
| year | O | Int | 1–9999. |
| note | O | Text | Which claims this supports and any qualifications. |

## 9. Review history and catalog checks

### [[reviews]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Review identifier. |
| kind | R | Enum | editorial, reproduction |
| reviewer | R | Line | Responsible person or team. |
| date | R | Date | Must not exceed spec.updated. |
| result | R | Enum | pass, fail, inconclusive |
| report | R | Text | Scope, evidence, exceptions and reproduction instructions or report locator. |
| independent | R | Flag | True asserts independence from the entry authors. |
| implementation | C | Line | Required only for reproduction. Identify implementation and revision. |
| language | C | Line | Required only for reproduction. Programming language or environment. |
| checks | C | ID[] | Required only for reproduction. References checks.id. |

All reviews concern this exact entry version. For draft or withdrawn, reviews are optional. Reviewed and reproduced require at least one passing independent editorial review. Reproduced additionally requires two passing reproduction records with distinct implementation strings, each covering every check ID, at least one of those two independent. Reject an independent record whose reviewer exactly equals an author string. For reviewed or reproduced reject any failed record for the current release. Keep failures of earlier drafts in their original history. Independence of codebases and actual identities still require human review.

Catalog admission must enforce unique (spec.id, spec.version), immutable published bytes, resolvable internal catalog links and acyclic supersession as specified above. A withdrawn version is marked by a separate catalog notice if it was already published. Never change its stored bytes. A new release can carry withdrawn status. Publish incompatible behavioral changes under a new major version, compatible additions under a minor version and clarifications under a patch. Editorial review decides which applies.

Before recommending an entry, verify attribution and reuse terms, adequate procedure detail, correctness reasoning, parameter coverage, plausible performance evidence and test adequacy. Check supersession against the named workloads. Ask an independent implementer to report ambiguities. An example license label or a well-formed citation alone is insufficient for publication.

## 10. Validator implementation guide

1. Decode bytes strictly and parse TOML with source locations. Stop if parsing fails. Report an unsupported format separately from invalid 1.0 content.
2. Validate the closed root and nested records. Reject wrong types before checking values. Collect independent errors in one pass where practical.
3. Build per-array symbol tables. Detect duplicates before resolving any references. Skip dependent checks when a malformed field prevents a reliable decision.
4. Evaluate local conditions, numeric bounds and fixture syntax. Build reverse indexes by operation and performance scenario. Check coverage, evidence and status rules.
5. Return the offline result. If a catalog snapshot was supplied, run catalog checks separately. Never execute downloaded instructions, evaluate pseudocode or fetch URLs during file validation.
6. Emit a machine-readable diagnostic per finding. Recommended fields are code, severity, path, message, expected, actual, line and column. Use zero-based array indices and one-based source positions. Sort by source position and then code. Resource exhaustion should return an indeterminate result rather than a false declaration of invalidity.

A practical split is a typed schema for closed records, enums and presence, followed by semantic passes for cross-record relationships. Preserve the difference between integers and floats, including 1 versus 1.0. A conversion through ordinary JSON can lose that distinction. A validator can run in linear time in file size plus references using indexed lookups, excluding optional catalog processing.

## 11. Validator acceptance tests

Start each test with an unmodified copy of Appendix A. Mutate only the indicated data. A negative test may produce additional findings. The named codes are suggested diagnostic categories.

| Change | Expected outcome |
|---|---|
| No changes | Valid draft. License requires editorial review. |
| Remove aliases and tags | Valid |
| Add an unfamiliar well-formed domain ID | Valid |
| Change format to quoted 1.1 | Unsupported format |
| Remove quotes from updated | Invalid type |
| Set updated to quoted 2026-02-29 | Invalid date |
| Add assessment.rating | Unknown key |
| Set strengths to an empty array | Empty array |
| Duplicate the operation record | Duplicate ID |
| Add randomized alongside deterministic | Conflicting properties |
| Add approximate in place of exact | Missing accuracy and qualifying check |
| Set supersession to partial | Missing successor |
| Add an alternative with conditions but no entry | Valid if target and reason supplied |
| Set integer min to 1.0 | Invalid type |
| Set max to 1 and min_open to true | Empty domain |
| Set parameter default to false | Invalid type |
| Set operation invariants to ["missing"] | Unresolved reference |
| Remove costs | Missing root and operation cost |
| Remove performance and observations | Missing practical assessment |
| Remove observations alone | Valid analytical scenario |
| Change basis to judgment while retaining observation | Forbidden observation |
| Change basis to measured | Missing protocol, implementation, date and runs |
| Change basis to published | Missing source reference |
| Change memory unit to ms | Incompatible unit |
| Change value to nan | Nonfinite number |
| Replace value with low = 10 and high = 5, statistic range | Reversed interval |
| Remove the differential check | No behavioral coverage |
| Add error to the first case | Exclusive fields violated |
| Use JSON input with two identical object keys | Invalid fixture |
| Change status to reproduced | Missing review evidence |

Also test the positive branches. A measured scenario becomes structurally valid with a nonempty implementation identifier, protocol, runs = 1 and a date equal to spec.updated, keeping the observation. A published scenario instead needs a sources array pointing to a complete source record. These synthetic mutations test format behavior only. Never publish invented evidence.

## Appendix A. Complete example

The example deliberately uses an analytical capacity estimate. It makes no timing claim. The license label is illustrative. The separate TOML file is identical to the following block.

```toml
[spec]
format = "1.0"
id = "sliding-argmax-deque"
version = "1.0.0"
title = "Earliest sliding maximum with a monotonic deque"
summary = "Report the earliest index of a maximum in each complete fixed-width window."
status = "draft"
language = "en"
updated = "2026-12-28"
authors = ["AlgSpec example editors"]
license = "LicenseRef-Example"
origin = "Illustrative derivation from the dominance argument in method.correctness."

[classification]
kind = "algorithm"
domains = ["signal-processing", "analytics"]
tasks = ["range-query", "selection"]
techniques = ["monotonic-queue"]
inputs = ["sequence", "integer"]
access = ["streaming", "sequential"]
properties = ["deterministic", "exact", "online"]
execution = ["serial"]
aliases = ["Running maximum index"]
tags = ["rolling-window", "time-series"]

[assessment]
applications = ["Track peak sample positions in fixed-rate sensor streams."]
avoid = ["Use a scan for a single window or a range index for arbitrary query intervals."]
strengths = ["Consumes input once and preserves the earliest tie."]
drawbacks = ["A single arrival can evict a full window of candidates."]
implementation = "moderate"
difficulty_reason = "The strict comparison and expiration order are easy to get wrong."
failure_modes = ["Removing equal values loses the earliest winner."]
supersession = "unknown"

[contract]
inputs = "A finite sequence x of signed integers and integer width k. Indices start at zero."
outputs = "Emit the earliest maximum index for every complete window in arrival order."
preconditions = ["Values and stream positions are exactly representable."]
postconditions = ["For valid k emit max(0,n-k+1) indices. Leave the input unchanged."]
errors = ["For k <= 0 return invalid-width before reading the sequence."]
edge_cases = ["An empty input or k > n produces no indices for valid k."]
freedom = ["Choose any constant-time deque representation and local error encoding."]

[[parameters]]
id = "k"
type = "integer"
meaning = "Number of consecutive items in the window."
min = 1

[method]
state = "A deque of index and value pairs, initially empty."
steps = """
Reject nonpositive k. For each pair (i,v), starting with i = 0,
expire entries at the front with index <= i-k if i >= k.
Remove entries from the back while their values are strictly below v.
Append (i,v). When i >= k-1, emit the front index.
"""
correctness = """
A later larger value remains eligible longer than any smaller value it removes.
Equal values survive in arrival order. The front is therefore the earliest
eligible maximum. Each removal shortens the deque, and input is finite.
"""
pitfalls = ["Guard subtraction when using unsigned indices."]

[[invariants]]
id = "order"
statement = "Indices strictly increase and values never increase from front to back."
when = "After each append."

[[operations]]
id = "scan"
behavior = "Run the complete method on x with width k."
invariants = ["order"]

[complexity]
symbols = ["n = sequence length", "k = valid width"]
model = "Constant-time comparisons and deque ends. Output is streamed."
space = "O(min(n,k) + 1) auxiliary words"
reason = "Each item enters once and leaves at most once. At most k candidates survive."

[[costs]]
operation = "scan"
worst = "O(n + 1)"
typical = "O(n + 1) for a full scan of valid input"

[[performance]]
id = "sensor"
operation = "scan"
basis = "analytical"
workload = "One million 32-bit sensor readings, k = 1024, mostly decreasing with occasional spikes."
environment = "Single CPU thread, preallocated 1024-slot ring, two packed 32-bit words per slot."
expectation = "Expect low allocation pressure after setup but uneven per-reading latency. A new peak can empty the queue."
bottlenecks = ["Bursts of comparisons and back removals at a sudden peak."]
sensitivity = "Increasing runs keep one entry. Decreasing runs fill the ring."
comparison = "A scan per window uses less state but repeatedly reads up to 1024 values per output."
evidence = "1024 slots times 8 bytes gives 8192 bytes of reserved payload, excluding counters, alignment and output."
limitations = "Capacity calculation only. No elapsed time measurements or guaranteed latency."

[[observations]]
scenario = "sensor"
metric = "memory"
unit = "bytes"
statistic = "capacity"
value = 8192
scope = "Reserved pair payload only."

[[checks]]
id = "reference"
operations = ["scan"]
kind = "differential"
procedure = "Enumerate lengths 0 through 7 over -1, 0, 1 and widths -1 through n+1. Scan each complete window left to right."
acceptance = "Reject nonpositive widths. Otherwise match every index of the first largest value."

[[checks]]
id = "inspection"
operations = ["scan"]
kind = "review"
procedure = "Inspect deque updates and count insertions and removals."
acceptance = "Confirm the order invariant and at most n inserts and n removals over each valid scan."

[[cases]]
id = "tie"
operation = "scan"
input = '{"x":[5,5,1],"k":2}'
expected = '[0,1]'

[[cases]]
id = "invalid"
operation = "scan"
input = '{"x":[],"k":0}'
error = "invalid-width"
```
