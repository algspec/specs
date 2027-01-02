# Algorithm Specification 1.4

**AlgSpec • Proposed interchange format • January 2027**

This proposed edition defines the AlgSpec 1.4 interchange format and the publication rules for algspec.org. A downloaded file identifies the algorithm, the exact release and the documentation for its format. A published file also identifies where to retrieve the original bytes.

An AlgSpec describes one reusable computational method or one closely coupled family of operations. It gives a developer enough information to choose the method, reproduce it, predict practical tradeoffs and challenge the result. The same file supplies a catalog record, a human reference and selectively retrievable input to a coding agent.

### What changed in 1.4

- A dedicated Randomized and Probabilistic Algorithms category is identified by `classification.properties` containing `randomized`.
- Every format 1.4 randomized entry provides a machine-readable `[randomness]` table describing result correctness, randomness phase, runtime and space guarantees, failure detection and recovery, reproducibility and error configurability. Deterministic entries forbid the table.
- The table complements the prose in `contract.randomness`; it does not replace distributions, independence assumptions or the required statistical check.

### Retained from 1.3

- A draft is ready to use. Published adds AI testing across six categories. Withdrawn advises against use.
- Two dates record independent AI review and human review. Both may be blank on a published release. Independent AI review includes reproducing the algorithm from the specification alone.
- The status vocabulary uses draft, published and withdrawn, with required validation date keys. Select the schema by format before interpreting status. See §9 for migration and recommendation rules.

### Retained from 1.2

- Authors can describe problems in everyday language and declare task-specific capabilities. A missing capability leaves the answer unknown.
- Twelve relationship kinds support navigation by permanent ID. Catalogs generate backlinks, preserve version pins and flag names that could become links.
- Link maintenance qualifies for a PATCH release. Published releases remain immutable.
- The discovery profile defines task pages, comparisons, search, related entries and four machine-readable indexes. A standalone reader can implement the file format independently.

### Retained from 1.1

- Algorithm IDs use spelled-out names with meaningful qualifiers and have a 64-character limit. Common abbreviations remain searchable through aliases.
- Downloads carry the algorithm ID and release in the filename, for example `split-block-bloom-filter-1.0.0.toml`.
- The required `spec.format_url` points to the documentation for the declared format. The `spec.canonical_url` identifies the exact TOML release. Only unpublished drafts may omit it.
- All four public routes for an algorithm share the `/specs/` prefix. The two HTML routes end in a slash. The two download routes end in `.toml`.
- Algorithm behavior, performance evidence, and checks retain their 1.0 meanings.

## 1. Reading the standard

Sections 2–9 define conformance. Within §9 the discovery profile applies only to publishers claiming that profile. AlgSpec.org should implement the profile. A file validator has no website obligations. Section 10 gives implementation guidance. Section 11 supplies validator test cases. The final appendix contains a complete instance. “Must” denotes a requirement, “should” a recommendation. Examples never introduce new requirements.

Three results must remain distinct.

- **File validity** is an offline, deterministic decision covering syntax, field rules and local consistency. Apply all rules for the declared status. A local filename warning does not invalidate the content.
- **Catalog eligibility** adds uniqueness across releases, resolution of links and editorial checks. An offline validator reports external checks as unverified.
- **Algorithm quality** requires technical judgment and implementation evidence. A parseable cost expression, performance claim or proof sketch can still be false.

The file is self-contained. Reading referenced publications, downloading code or resolving other entries must never be necessary to parse or validate a file. A dependency link cannot substitute for a missing essential step. Product architecture, deployment instructions, prompt templates and executable build hooks are outside this format.

## 2. Encoding and common types

Use one UTF-8 file without a byte order mark, conforming to [TOML 1.0.0](https://toml.io/en/v1.0.0). Reject malformed UTF-8, TOML syntax errors, duplicate keys and redefinitions. Validate the resulting data model. Equivalent legal TOML spellings have identical meaning, including arrays of inline tables. Order of table keys, comments and source whitespace have no effect. Preserve array order. Section 3 defines the canonical filename. Local filenames are separate from file contents.

Every record is closed. The capabilities map uses the explicit key grammar in §3. Reject unknown keys at every level, including arbitrary extension tables. Field names, IDs and enum strings are case-sensitive. Every key is required exactly once unless marked O or C. **R** means required, **O** optional, **C** conditional under the stated rule. A conditional field is forbidden when its condition is false unless explicitly allowed. Within optional records the same rules apply to each present record. Omission means unspecified. Except for the two blank validation dates defined in §3, empty strings, empty tables as substitutes for values, null sentinels and type coercion are prohibited.

| Type | Exact acceptance rule |
|---|---|
| Text | TOML string containing at least one character other than ASCII space, tab, CR or LF. No ASCII control characters except tab, CR and LF. Reject DEL. May contain Markdown, equations or pseudocode. |
| Line | Text with no tab, CR, LF or leading or trailing ASCII space. |
| ID | Line of 1–64 ASCII characters matching the entire expression `[a-z][a-z0-9]*(-[a-z0-9]+)*`. |
| Version | Line of three dot-separated decimal integers, each 0–2147483647, no leading zeros except zero itself. No prefix, suffix or build label. |
| Date | Use the ISO 8601 extended calendar date format `YYYY-MM-DD` in a quoted TOML string, for example `"2026-12-31"`. Require a valid Gregorian date with a four-digit year (0001–9999), a two-digit month and a two-digit day. Use ASCII digits and literal hyphens. Reject native TOML dates and timestamps. |
| Int | TOML integer in signed 64-bit range. A boolean is never an integer. |
| Num | Int or finite TOML binary64 float. Reject NaN and infinities. Compare actual numeric values without rounding integers to binary64. |
| Flag | TOML boolean, true or false. |
| Enum | Line exactly equal to one listed literal. Commas in lists below separate choices. |
| T[] | Nonempty TOML array of the stated scalar type with no duplicates after TOML decoding. Compare strings by exact Unicode scalar sequence without normalization. |
| Records | Nonempty array of tables. Item requirements are defined under the corresponding heading. |
| JSON | Text containing exactly one JSON value under the restricted fixture rules in §8. |

All nonempty string subtypes inherit Text restrictions. A BlankDate is either the exact empty TOML string or a Date. Lengths count Unicode scalar values. No defaulting or trimming is implied. No optional array can be present and empty. No native TOML time or date type occurs anywhere. There is no implicit conversion from a string to a number.

### Root inventory

| Root key | Presence | Type and cardinality |
|---|---|---|
| spec | R | Table, one |
| classification | R | Table, one |
| discovery | O | One nonempty table of search phrases (§3) |
| capabilities | O | One nonempty map from capability names to Flag (§3) |
| randomness | C | Table, one; present exactly when `classification.properties` includes `randomized` (§3) |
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
| reviews | O | Detailed reports of additional validation (§9) |

All arrays of records with an id field require unique IDs within that array. IDs in different arrays may coincide. References always target a named array and must resolve exactly once. No ordering constraints apply to references.

## 3. Identity and discovery

### [spec]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| format | R | Enum | 1.4 only, quoted. Dispatch on this string before validating the version-specific schema. |
| format_url | R | Line | Exactly `https://algspec.org/formats/1.4/`. Identifies the documentation for this format. |
| id | R | ID | Permanent catalog key for the method or variant. |
| version | R | Version | Release of this entry, independent of format. |
| canonical_url | C | Line | Required for all non-drafts and for every catalog publication. Optional for an unpublished draft. If present, must equal the versioned TOML URL defined below. |
| title | R | Line | 1–160 characters. Human-readable method name. |
| summary | R | Line | 1–400 characters. State the problem and distinguishing feature. |
| status | R | Enum | draft, published, withdrawn (§9) |
| independent_ai_review | R | BlankDate | Latest successful independent AI review including reproduction (§9), or `""`. |
| human_review | R | BlankDate | Latest successful human review, or `""`. |
| language | R | Line | Two or three lowercase ASCII letters, optionally followed by a hyphen and two uppercase ASCII letters. Syntax only, e.g. en or pt-BR. |
| updated | R | Date | Date of this revision. |
| authors | R | Line[] | AI models and people who wrote this specification, one author per string. List the primary AI author first. |
| license | R | Line | One catalog license label matching `[A-Za-z0-9][A-Za-z0-9.+-]{0,95}` in full. Syntax does not establish permissions. |
| origin | R | Text | Original derivation, attribution or summary of how the variant was obtained. |
| maintainers | O | Line[] | Current contacts by public name or handle. |
| change | O | Text | Changes since the preceding release and their impact. |
| withdrawal | C | Text | Required only for withdrawn. Explain the reason and recommended action. |

### Crediting specification authors

In `spec.authors`, credit the AI model or models that wrote the specification as primary authors, followed by any human coauthors. Avoid collective labels such as `AlgSpec contributors`. Use one of two forms for each entry.

- **AI model.** Give the full model name, including provider and version, followed by the reasoning level used in parentheses, for example `OpenAI GPT Astra 6.3 (medium)`.
- **Human.** Give the person's name and, if they choose to share it publicly, their email address in angle brackets, for example `Carlos Reyes <carlos@example.com>`. The name alone, `Carlos Reyes`, is sufficient.

### Choosing an algorithm ID

Use the established name of the algorithm or variant, spelled out in lowercase with hyphens between words. The shared 64-character ID limit counts all characters in `spec.id`, including internal hyphens. The separator before the release number, the release number itself and `.toml` are outside the limit. The display title retains its own 160-character limit.

| Method | Canonical `spec.id` | Search alias |
|---|---|---|
| Hierarchical Navigable Small World | `hierarchical-navigable-small-world` | HNSW |
| Adaptive Radix Tree | `adaptive-radix-tree` | ART |
| Counting Bloom Filter | `counting-bloom-filter` | — |
| Blocked Bloom Filter | `blocked-bloom-filter` | — |

For example, publish `hierarchical-navigable-small-world-1.0.0.toml` and include `"HNSW"` in `classification.aliases`. Aliases may be shared by several entries. They do not reserve IDs or create download routes.

Before assigning an ID, search existing names and aliases. Reuse the established ID for another release of the same method. If distinct methods share a name, qualify the new ID with the distinguishing technique, variant, application or author's surname. For example, `hoare-partition` and `lomuto-partition` distinguish two partition schemes. Never append an arbitrary number to resolve a collision.

If the full name exceeds 64 characters, remove redundant words or use a shorter descriptive phrase that preserves the distinguishing terms. Keep the full name in `spec.title` or `classification.aliases`. Do not truncate a word, drop the distinguishing qualifier or substitute initials to fit.

Offline validators enforce syntax and length. Catalog editors review the meaning and uniqueness of each new name before publication. Once assigned to a published method, an ID remains reserved for that method even after withdrawal.

### Release identity and filenames

The pair `(spec.id, spec.version)` identifies one release across all formats. The ID identifies the algorithm or variant. The version identifies the release of its specification. The format selects the schema used to read it. An algorithm at version `1.0.0` can use format `1.4`.

Construct the canonical filename by literal concatenation:

```text
filename = id + "-" + version + ".toml"
canonical_url = "https://algspec.org/specs/" + filename
```

Use the decoded field values exactly as supplied, after validating their types and syntax. Do not add a `v` prefix, format number, locale, status or date. To parse a canonical name, remove the final `.toml`, split at the **last hyphen**, and validate both parts independently. For example, `radix-2-fast-fourier-transform-1.10.3.toml` identifies `radix-2-fast-fourier-transform` at version `1.10.3`. The version grammar excludes hyphens, so the split is unique.

The publication filename must match exactly, including case. When validating a local file with a known basename, warn on a mismatch and report the expected name. Skip that check for an unnamed stream. A user may rename a download without changing its identity. Derive identity from the validated fields inside the file.

### Self-documenting header

The following excerpt illustrates the two URL fields. Appendix A contains a complete file.

```toml
[spec]
format = "1.4"
format_url = "https://algspec.org/formats/1.4/"
id = "split-block-bloom-filter"
version = "1.0.0"
canonical_url = "https://algspec.org/specs/split-block-bloom-filter-1.0.0.toml"
```

Both URL fields use exact string equality after TOML decoding. This requires absolute HTTPS URLs at the canonical host and excludes query strings, fragments, alternate hosts, ports, percent-encoded substitutions and extra path components. The trailing slash on the format URL is required. A TOML URL has no trailing slash. Validate these strings offline without following redirects or testing reachability.

An offline validator permits a draft to omit `canonical_url`. The publication pipeline must require it even when the release retains draft status. Presence of a URL alone establishes neither publication nor authenticity. A mirror distributes the unchanged file with its original canonical URL. Record publications, datasets and other intellectual sources in `[[sources]]` and describe derivation in `spec.origin`.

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
| maturity | O | Enum | experimental, established, historical, unknown. Describes method adoption separately from release status and validation dates. |

Require exactly one of deterministic and randomized. Use randomized when the defined method relies on random choices, even if a fixed seed permits replay. At most one member of each pair may appear together — exact/approximate, online/offline, stable/unstable, in-place/out-of-place, mutable/immutable. Omit an irrelevant pair. Exactness concerns the answer. A randomized algorithm can be exact. Classify the specified variant only. Create separate entries for incompatible guarantees.

An entry with `randomized` belongs to the dedicated **Randomized and Probabilistic Algorithms** category. Format 1.4 requires the `[randomness]` table for every randomized entry and forbids it otherwise. The `contract.randomness` prose remains required and explains distributions and independence assumptions; the table classifies the observable consequences of randomness. Catalog editors may label the category with the domain ID `randomized-and-probabilistic-algorithms`; the open domain vocabulary does not make that ID mandatory.

```toml
[randomness]
result_correctness = "one-sided-error"
randomness_phase = ["construction", "update", "query"]
runtime_guarantee = "expected"
space_guarantee = "fixed"
failure_detection = "impossible"
failure_recovery = ["accept-error"]
reproducibility = "deterministic-seed"
error_configurability = "configurable"
```

### [randomness]

Present exactly when `classification.properties` includes `randomized`; forbidden otherwise. All fields below are required inside a present table, optional arrays are forbidden, and duplicate values are rejected.

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| result_correctness | R | Enum | exact, approximate, one-sided-error, two-sided-error. Exact always returns the specified answer. Approximate returns an answer within a stated error bound. One-sided error permits an error in only one outcome direction; two-sided error permits errors in either direction. |
| randomness_phase | R | Enum[] | Nonempty subset of construction, query, update, continuous. Construction uses randomness while building or preprocessing state. Query uses randomness while answering a read. Update uses randomness while mutating state. Continuous uses randomness throughout ongoing stream or background processing. |
| runtime_guarantee | R | Enum | worst-case, expected, high-probability, amortized. worst-case bounds every execution. expected bounds the average over random choices. high-probability bounds time with a stated probability and failure condition. amortized bounds a sequence of operations. |
| space_guarantee | R | Enum | fixed, bounded, expected, high-probability. fixed uses a constant or configured budget. bounded is a hard upper bound that may depend on input or parameters. expected bounds average storage over random choices. high-probability bounds storage with a stated probability. |
| failure_detection | R | Enum | detectable, undetectable, impossible. detectable means the method can signal that a randomized failure or error occurred. undetectable means the failure can occur without a reliable signal. impossible means the contract admits no failure of the relevant kind, so detection is unnecessary. |
| failure_recovery | R | Enum[] | Nonempty subset of retry, rebuild, fallback, accept-error. retry repeats the randomized attempt. rebuild reconstructs derived state. fallback switches to a deterministic or alternative procedure. accept-error returns an error, false answer or approximation without recovery. |
| reproducibility | R | Enum | deterministic-seed, nondeterministic. deterministic-seed reproduces all random choices from the documented seed and inputs within the declared environment. nondeterministic makes no seed-replay guarantee. |
| error_configurability | R | Enum | fixed, configurable, adaptive. fixed error parameters are prescribed by the specification. configurable lets the caller choose error parameters before use. adaptive adjusts error parameters from observed data or workload. |

`result_correctness = "exact"` conflicts with `classification.properties` containing `approximate`; any other `result_correctness` conflicts with `classification.properties` containing `exact`. The listed values describe the specified variant and its declared environment. A randomized exact method can still have an expected or high-probability runtime guarantee, and a one-sided-error method still chooses whether the permitted direction is a false positive or false negative in the contract and method text.

### [discovery]

Supply at least one field when present. Write in the language of the entry. A reader should be able to describe a problem without knowing the algorithm’s name.

| Field | Req | Type | Meaning |
|---|---|---|---|
| problems | O | Line[] | Short descriptions of desired outcomes, preferably starting with a verb. |
| search_terms | O | Line[] | Phrases people use to search for this technique or problem. |
| common_applications | O | Line[] | Recognizable systems or use cases where the method applies. |

Use `classification.aliases` for names of the method, `classification.tasks` for stable problem categories and `assessment.applications` for the technical justification. The short phrases supplement those fields. Avoid repetition, unrelated popular terms and claims absent from the specification.

### [capabilities]

This table is a typed map, the sole exception to the closed list of field names. Each key must match `[a-z][a-z0-9]*(_[a-z0-9]+)*` in full and have 1–64 ASCII characters. These field names use underscores. Catalog IDs continue to use hyphens. Each value must be a Flag. Dotted substructures, strings, numbers and empty maps are invalid.

A true value affirms the defined proposition under the stated contract. False denies it. Absence supplies no evidence either way. If a value depends on a mode or parameter and the definition does not resolve that distinction, omit the key and explain the conditions in `assessment.selection_advice`. A declaration describes the specified variant. It cannot expand its contract.

#### Capability registry

Use [AlgSpec-Capabilities-1.0.0.md](../../capabilities/1.0.0/AlgSpec-Capabilities-1.0.0.md) for the independently versioned definitions, applicable tasks, examples and interpretation guidance. Its companion [capabilities.json](../../capabilities/1.0.0/capabilities.json) supplies the machine-readable registrations. Edition 1.0.0 is the baseline for this format. Record the exact registry release used for catalog checks in the build manifest. Compatible vocabulary additions require no change to this format or existing files.

The format governs the map syntax and Boolean semantics. The registry governs key meanings and task eligibility. Do not add a registry version field to the TOML. Use the registry selected by the catalog for admission and preserve historical interpretation when displaying older releases. Appendix A illustrates a declaration.

A catalog must register each published key with one stable definition and one or more applicable task IDs. At least one applicable task must match the entry after task synonym resolution. Reuse a key across tasks only with identical semantics. Introduce a new name for a changed meaning. Validate syntax offline. An unregistered or inapplicable key blocks admission until the vocabulary or entry is corrected. Registrations may accompany the submission. Readers must preserve unfamiliar well-formed keys and avoid guessing their meaning.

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
| kind | R | Enum | superseded-by, supersedes, alternative, variant-of, component-of, uses, complements, derived-from, specialization-of, generalization-of, compared-with, inspired-by |
| target | R | Line | Canonical human name, even if absent from the catalog. |
| entry | O | ID | Permanent spec.id of another method. Required at admission for a known catalog target. Never use an alias, URL or filename. |
| version | O | Version | Exact target release. Allowed only with entry. |
| reason | R | Text | Technical difference and tradeoff. |
| conditions | C | Text | Required for superseded-by and supersedes. Optional for all others. Describe workloads and remaining exceptions. |
| sources | C | ID[] | Local sources.id values. Required for compared-with, optional otherwise. |

Require at least one superseded-by record for partial or general and zero for unknown or none-known. An entry describing the older method points **to** its replacement using superseded-by. Multiple successors are allowed. Reject duplicate (kind, target) pairs and duplicate (kind, entry) pairs where entry is present. Combine conditions for the same link. A pin identifies one release. An optional entry link can remain unresolved offline. In a catalog, resolve it and the specified version if present. Reject cycles in the combined supersession graph after orienting edges from older to newer. Ignore relations without catalog IDs for that graph.

### Relationship semantics and reverse navigation

Read each row from the declaring method A toward target B. The final column is the label shown on B for a link back to A. Only the first column contains permitted wire values.

| kind | What the author asserts | Reverse label |
|---|---|---|
| alternative | A and B compete for a stated task under overlapping conditions. | Alternative |
| variant-of | A changes a design choice within B’s method or family. | Has variant |
| supersedes | A is preferable to B under the stated conditions. | Superseded by |
| superseded-by | B is preferable to A under the stated conditions. | Supersedes |
| component-of | A forms part of B’s defined procedure. | Has component |
| uses | A employs B as a technique or subroutine. | Used by |
| complements | Using A and B together provides a stated benefit. | Complements |
| derived-from | A adapts identifiable steps or structure from B. | Basis for |
| specialization-of | A restricts B to a narrower problem or input class. | Generalization of |
| generalization-of | A extends B to a wider class while retaining B as a special case. | Specialization of |
| compared-with | A published comparison evaluates both methods. Identify the workload, metric and citation. | Compared with |
| inspired-by | B motivated A without a direct procedural derivation. | Inspired |

For example, the following record belongs in a Bloom filter entry if the indicated target ID exists.

```toml
[[relations]]
kind = "alternative"
target = "Binary Fuse Filter"
entry = "binary-fuse-filter"
reason = "Binary fuse filters can reduce space per key at similar false-positive rates but require a batch build."
conditions = "Consider this option when the set stays fixed between rebuilds."
```

Omit `version` for ordinary navigation. Include it when the claim depends on a particular release. The version of the target specification is independent of the version of software measured in a paper. Cite evidence separately. Keep `target` readable offline even when `entry` is supplied. A renamed display title never changes the identity of an existing link.

Choose the most informative kind. A measured comparison alone implies no preference. Shared terminology alone establishes no ancestry. Include conditions whenever a reader might otherwise infer a universal advantage. For `compared-with`, at least one referenced source must document the comparison. Reviewers should also verify ancestry claims against their sources.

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

## 9. Release status, validation and catalog checks

### How agents should interpret status

| spec.status | Meaning | Selection |
|---|---|---|
| `draft` | Ready to use. The author has yet to establish completion of the full AI testing process. | Available by exact version. An agent may use it and should check outstanding assumptions. |
| `published` | The author confirms that an AI agent completed all feasible validation below and resolved any discrepancies affecting the claims. | Eligible for the default recommendation even with both dates blank. |
| `withdrawn` | Use is no longer recommended. Read `spec.withdrawal` for the reason and next action. | Exclude from recommendations and new selections. Preserve access for historical use. |

An incomplete working file belongs in staging. Both drafts and published entries must be usable under their stated contracts. Status describes a specification release. Assess the algorithm’s maturity, workload fit and performance evidence separately. Throughout this document, publishing a file means making its bytes publicly available. Immutability applies to every public release, including drafts.

### AI testing for published status

The authoring AI may run the entire process. Neither additional review is required for publication. Evaluate every category against the specified variant and its operating conditions.

| Category | Work to complete |
|---|---|
| Schema validation | Validate the final TOML against the declared format, including cross-references and semantic rules. |
| Reference implementation | Implement and execute the specified operations. Resolve ambiguities surfaced by implementation. |
| Functional testing | Exercise ordinary inputs, state transitions, results and promised error behavior against expected outcomes. |
| Boundary testing | Exercise relevant extremes, ties, empty or degenerate cases, invalid inputs and representation limits. |
| Differential testing | Compare against a separate trusted implementation or a simple oracle, even on small inputs. For variable outputs compare the required properties, distributions or tolerances. |
| Performance testing | Run representative workloads and check the claimed time or resource behavior. Describe relevant limits. Apply §7 to any reported measurements. |

Schema validation and an executable reference implementation are essential. For other categories, complete all feasible checks. When any part cannot reasonably be performed, explain the specific limitation and coverage achieved in `spec.origin` or the relevant performance limitations. For example, report which CPU path ran if GPU hardware was unavailable. A planned check, analytical estimate or cited benchmark alone does not establish that the AI ran a test. Resolve failures or narrow unsupported claims before assigning published status. A poor benchmark result can still support publication when the specification accurately describes it.

Status is an author declaration. An offline validator verifies structure and consistency only. It cannot establish that execution occurred. Keep the available run evidence with the project. No separate benchmark program or public implementation artifact is required.

### Additional validation dates

Each key must be present in `[spec]`. An empty string means no successful validation of that kind is recorded. For both `independent_ai_review` and `human_review`, a nonempty value must be the completion date in ISO 8601 extended calendar date format `YYYY-MM-DD`, quoted as a TOML string. The date must not exceed `spec.updated`. Use the latest applicable success. Leave the field blank after a superseding failure until resolved. Record failed or inconclusive findings in optional reports. Investigate any material contradiction regardless of status.

#### Independent AI review

Set `independent_ai_review` only after a separate AI agent completes all of the following steps successfully.

1. Start in a fresh context with the exact specification as the sole description of the algorithm. Do not supply the authoring conversation, original implementation or another implementation of the method.
2. Build and run a separate implementation from the TOML alone. Record ambiguities, omissions, inconsistencies and assumptions. If essential details require outside clarification, report the gap and repeat the review on the corrected specification.
3. Verify correctness and boundary behavior. Run the applicable checks and cases, add adversarial inputs and compare against independently derived expectations or a simple oracle. Respect the specified tolerances and statistical criteria.
4. Test performance claims under representative conditions. Distinguish measured results from predictions and account for differences in workload and hardware. Report any limitation that prevents verification of a material claim.
5. Report discrepancies, their impact and the evidence supporting the outcome. Confirm success only when the reproduction works and no material issue remains unresolved. Record the completion date, leaving the field blank when the result is inconclusive or unsuccessful.

An editorial reading, a self-check by the authoring agent or a rerun of the original code cannot establish independent AI review. Reproduction is part of this review and has no separate date field.

#### Human review

Set `human_review` when a person has successfully assessed the contract, algorithm, reasoning, edge cases, performance evidence and selection guidance. A human reviewer may implement the algorithm but need not do so. Neither review implies the other.

Record only validations covering the content of this release. A date-only PATCH may report a validation of the unchanged technical content if its scope still applies. Reassess coverage after changes and clear dates no longer supported.

Example of a published entry with no additional validation, shown as an excerpt from `[spec]`.

```toml
status = "published"
independent_ai_review = ""
human_review = ""
```

### [[reviews]]

| Field | Req | Type | Valid values and meaning |
|---|---|---|---|
| id | R | ID | Review identifier. |
| kind | R | Enum | editorial, reproduction |
| reviewer | R | Line | Responsible person, team or AI agent. |
| date | R | Date | Must not exceed spec.updated. |
| result | R | Enum | pass, fail, inconclusive |
| report | R | Text | Scope, evidence, exceptions and reproduction instructions or report locator. |
| independent | R | Flag | True asserts independence from the entry authors. |
| implementation | C | Line | Required only for reproduction. Identify implementation and revision. |
| language | C | Line | Required only for reproduction. Programming language or environment. |
| checks | C | ID[] | Required only for reproduction. References checks.id. |

Detailed reports are optional for every status. Each report concerns this release and must agree with the summary dates. Identify AI or human participation in the report. For a successful independent AI review report use `kind = "reproduction"`, `independent = true` and `result = "pass"`. Use `kind = "editorial"` for a human assessment without implementation. A reproduction report alone does not establish AI participation. For an independent record, reject a reviewer identical to an author string. Actual independence requires separate assessment. A passing independent reproduction covers all applicable checks and identifies any exclusions in the report.

### Publication and release history

Catalog admission must enforce unique (spec.id, spec.version), immutable published bytes, resolvable internal catalog links and acyclic supersession as specified above. A withdrawn version is marked by a separate catalog notice if it was already published. Never change its stored bytes. A new release can carry withdrawn status. Publish incompatible behavioral changes under a new major version, compatible additions under a minor version and clarifications under a patch. Editorial review decides which applies.

#### Choosing a release number

| Change to a published entry | Release |
|---|---|
| Add, remove, correct or pin a relation, including resolving a name to an ID | PATCH, e.g. `1.0.0` → `1.0.1` |
| Clarify wording, add search phrases, correct classification or describe a capability already guaranteed by the contract | PATCH |
| Add a compatible operation or optional behavior | MINOR, e.g. `1.0.0` → `1.1.0` |
| Change existing results, tie rules, accepted inputs or failures incompatibly | MAJOR, e.g. `1.0.0` → `2.0.0` |
| Rebuild backlinks, search results, suggestions or indexes without changing TOML bytes | No release |

Apply the highest level warranted by the complete change. In particular, changing a referenced subroutine in a way that changes results is a behavioral revision. Reset lower components to zero when incrementing MAJOR or MINOR. Never reuse a published pair.

**Worked link update.** Suppose `bloom-filter-1.0.0.toml` names Binary Fuse Filter without an ID. After that entry appears, add `entry = "binary-fuse-filter"` to the existing record. Retain `spec.id`, set `spec.version = "1.0.1"`, update `spec.updated`, and describe the link in `spec.change`. Publish `bloom-filter-1.0.1.toml` with `canonical_url = "https://algspec.org/specs/bloom-filter-1.0.1.toml"`. Follow the normal review rules for these bytes. Once recommended, the new release supplies the current link and its backlink. The original file still contains the name alone. No reciprocal edit is required.

Changing a recommendation never forces a PATCH of entries with unpinned links. To move a stored pin, release a new version of the referring specification.

Before recommending an entry, verify attribution and reuse terms, adequate procedure detail, correctness reasoning, parameter coverage, plausible performance evidence and test adequacy. Check supersession against the named workloads. If an independent implementer reports ambiguities, resolve those affecting the contract before recommendation. An example license label or a well-formed citation alone is insufficient for publication.

### Public routes

Resolve the following paths against `https://algspec.org`. Substitute validated ID and version strings literally. The catalog selects the current recommendation using editorial policy. A newer draft does not automatically displace a recommended release.

| Path | Representation | Required behavior |
|---|---|---|
| `/specs/<id>/` | Current HTML page | Show the recommendation and release history, or explain why there is no current recommendation. |
| `/specs/<id>/<version>/` | Release HTML page | Describe this exact release, link its immutable TOML and display any later notices. |
| `/specs/<id>-<version>.toml` | Versioned download | Serve the original bytes directly at this permanent URL. This is the only valid `spec.canonical_url`. |
| `/specs/<id>.toml` | Current download | Temporarily redirect to the recommended versioned TOML using HTTP 302 or 307. Return 404 when no recommendation exists. |

The format documentation is shared by all entries and lives at `https://algspec.org/formats/1.4/`. It is separate from the four routes above. The path templates are unambiguous because an ID cannot contain a period.

For example, if version `1.0.0` is recommended, `/specs/split-block-bloom-filter.toml` redirects to `/specs/split-block-bloom-filter-1.0.0.toml`. A later recommendation changes the redirect target. The former release remains available at its original address. A withdrawal must remove that release from recommendation and update the HTML notices. Never redirect a versioned file to its replacement.

### Publication checks

1. Validate the complete file and require both URLs. For a new ID, apply the naming review in §3. Reject attempts to assign an existing ID to a different method, even at a different version. Check the canonical filename against the publication path and any download filename supplied through HTTP.
2. Reserve the ID and release pair. Compare previously published content byte for byte or against a trusted release digest. The catalog must reject changed bytes under an existing pair, including whitespace, comments and metadata edits. Republishing identical bytes is idempotent.
3. Serve the final versioned TOML directly, preserving UTF-8 bytes and line endings. If the response specifies a download filename, use the canonical filename. The publisher should set `Content-Disposition: attachment` with this filename so downloads through the moving alias retain their version.
4. Verify the staged routes and check public reachability after deployment. Compare the decoded HTTP payload with the release artifact. Verify that the format documentation resolves and the current redirect agrees with the recommendation. Revalidate moving routes when recommendations change. Report unavailable network checks as unverified, independently of offline validity.

### Migrating from format 1.3

1. Preserve format 1.3 files, bytes and validators intact. Earlier readers report 1.4 as unsupported.
2. New releases declare `format = "1.4"` and `format_url = "https://algspec.org/formats/1.4/"`. Deterministic entries need no randomness table. Randomized entries add `[randomness]` with all eight attributes and keep `contract.randomness`.
3. Existing 1.3 randomized releases remain valid members of the category through `classification.properties`. Publish a new release version to add structured attributes; never rewrite historical bytes.
4. Keep legacy recommendation rules for formats 1.0 through 1.2. Format 1.3 and 1.4 both recommend only published releases without a withdrawal notice.

### Migrating from formats 1.0 through 1.2

1. Keep historical validators, URLs, statuses and bytes intact. Earlier readers report 1.4 as unsupported. Keep legacy recommendation rules for older files.
2. Target every current active specification for a published 1.4 release. Use prior AI work where it covers the same technical content. Check the six categories, run any missing feasible tests and document limitations. A legacy status alone establishes no test result. Preserve withdrawals.
3. Set `format = "1.4"` and `format_url = "https://algspec.org/formats/1.4/"`. Preserve the ID. For public entries issue a new PATCH for metadata changes, for example 1.0.1 after 1.0.0. Update version, filename, canonical URL, updated and change together. A staged file never distributed may retain its intended version. Add `[randomness]` when the release is randomized.
4. Set both date fields to empty strings unless qualifying validation is documented. Never infer a date from the release date or a legacy status. An earlier AI review qualifies only if it included the independent implementation and verification required here. Use `published` once the process above is complete. Use `draft` for a usable entry awaiting completion.
5. Validate the new releases and select each published successor explicitly in the catalog. Remove obsolete preview selections. For 1.3 and 1.4 only published releases without a withdrawal notice qualify for recommendation. A later withdrawal notice overrides selection even if the immutable file says published. With no eligible selection, retain the history page and return 404 for the moving download.
6. Update templates, validators, snapshot consumers and site labels together. Check historical downloads against the trusted inventory and test each moving alias against its selected version. Display drafts as “Draft · Ready to use” and published entries as “Published · AI tested”. Show dates when present. A blank field carries no implication that review is scheduled.

### Catalog admission and editorial review

Validate the staged catalog as a unit so two entries submitted together can refer to each other. Index every published pair and every proposed pair. Resolve `entry` by exact ID and any `version` by exact pair. Reject missing IDs, missing pinned releases and self-links. An existing ID with no recommendation still has a history page. A withdrawn pin retains its exact destination and a visible warning.

For a new submission, require `entry` whenever the author identifies a cataloged method in `relations`. For a genuinely external target, omit both `entry` and `version`. Match names against titles and aliases to suggest candidates. Editors must disambiguate collisions and confirm identity before inserting an ID. An unrelated namesake may remain external. Never convert an arbitrary prose mention into a declared relation.

For supersession checks, collapse pins to method IDs, orient both spellings from older to newer, coalesce matching edges and reject cycles. Check the recommended set, each candidate substituted for its own recommendation, and the proposed final recommendation set. Preserve historical assertions separately. A reverse display link contributes no second edge. Apply the §4 supersession minimum to the author’s own records only.

Editors should check that each entry explains meaningful alternatives where available, includes familiar names and abbreviations, and states a problem in a practitioner’s words. Report the following as maintenance findings, separately from validation failures.

- Entries with no incoming or outgoing resolved links in the current graph.
- Unlinked names in explanatory prose, ambiguous aliases and possible duplicate task labels.
- Newly resolvable targets, stale pins, withdrawn destinations and conflicting recommendations.

When a new ID or alias appears, rescan unresolved names. Queue confirmed matches for a PATCH of the referring entry. Never fail an unchanged historical release because a target was added later. A catalog may maintain an editorial link overlay keyed by source ID, source version, kind and target name, mapping to a verified target ID. Mark it as editorial, check it for resolution and supersession cycles, and retire it from the current view when superseded by an authored link. It cannot repair an invalid submission or change a release’s declared claims.

### Discovery profile for catalog publishers

#### Link generation and history

Build a graph from the recommended release of each method. Record the source ID and version, target ID, optional target pin, kind, reason, conditions, evidence and provenance. Keep external names visible as text. Render an unpinned ID as `/specs/<id>/` and a pinned ID as `/specs/<id>/<version>/`. Provide ordinary HTML anchors with meaningful names. Escape text and sanitize rendered Markdown.

For each resolved edge, generate the reverse label from §4. Link back to the exact declaring release so readers can inspect the claim. Group backlinks by method and relationship. Merge equivalent reciprocal navigation while preserving each author’s wording, direction, pin and attribution. Never reverse the wording of a directional reason automatically. For example, on B show “A uses this method” with A’s original explanation. Generated backlinks do not modify `assessment.supersession` or propagate transitively.

On a method page distinguish current recommendations from claims pinned to older releases. On a release page show its own outgoing declarations and clearly separate current incoming links pinned to that release from general method links. Never present an unpinned link as evidence about one historical version. Keep editorial links and suggestions visibly distinct from declarations.

#### Search, vocabulary and recommendations

Maintain a taxonomy for task, domain, technique, input and tag IDs. Give each preferred term a label, definition, accepted ID synonyms and search phrases. Resolve synonyms within their dimension directly to one preferred ID. Reject cycles, ambiguous ID mappings and attempts to remap a canonical ID. Leave ambiguous free-text phrases searchable across multiple results. Preserve original IDs in downloads. An unfamiliar free ID remains valid and gets a provisional landing label pending review.

Index titles, IDs, aliases, tasks, problems, search terms, application phrases, summaries, selection advice and assessment text. Normalize case and whitespace for search only. Rank exact names and IDs highly, then direct problem and task matches, then supporting prose. Support combinations of classification facets and capabilities. Within one facet allow alternatives, across facets require all selected constraints. A requested true or false value requires an explicit match. Offer unknown separately. Explain matches and provide links to clear filters.

For example, “avoid disk reads for absent keys” should find membership filters through a problem phrase or curated synonym. A search for “HNSW” should find its spelled-out title through an alias. Test both styles of query with maintained fixtures. Semantic search is optional. Keep exact lookup and explicit constraints available independently of embeddings.

Show declared alternatives first. For additional suggestions, rank shared tasks ahead of shared techniques or applications, exclude the current method and duplicates, and break ties by ID. Label the reason, such as “Also solves range queries”. Do not infer superiority from similarity. An optional interactive graph should start with one neighborhood, allow filtering by kind and direction, and provide the same destinations as a keyboard-accessible list.

#### Task pages and comparison

Generate `/tasks/<task-id>/` for each preferred or provisional task with recommended entries. Explain the problem, give a small example, list applicable methods with decision advice and expose task-specific filters. Route accepted ID synonyms to the preferred page. Show related tasks and a comparison action. Index pages by problem wording so a reader can start without an algorithm name.

Support two to four distinct current methods at `/compare/<id-1>/<id-2>/` with up to two additional ID segments, one segment per ID and a trailing slash. For example, `/compare/binary-fuse-filter/bloom-filter/`. Use ascending ASCII ID order for canonical URLs. Resolve other permutations to that order. Reject duplicates, unknown IDs and invalid counts. Show release numbers, notices and links to exact releases. If a recommendation disappears, keep the column with a history link and an unavailable notice. Shared comparison links follow recommendations.

Align problem, preconditions, guarantees, limitations, capabilities, time and space by operation, implementation difficulty, hardware, maturity, release status and validation dates, strengths, drawbacks and selection advice. Separate unknown from false and inapplicable. Only mark inapplicable where the task definition rules out the question. Show measurement type, workload, scale, units, environment and source alongside performance. Where the evidence differs materially, show it separately and suppress rankings and speedup ratios. Keep selection conditions visible.

#### Machine-readable indexes

Publish the following UTF-8 JSON documents at the site root from one catalog snapshot. Each root object contains `schema` (string `"1.0"` for this index contract), `snapshot` (one opaque nonempty string shared by the build), and `items` (array, possibly empty). Clients combining indexes must check snapshot equality and retry on a mismatch. Use strings for IDs, versions and paths, JSON booleans for capability flags and arrays of strings for lists of terms or IDs. Omit absent optional values. Use site-relative paths beginning with `/`. Ignore unfamiliar additive response fields. These rules govern generated JSON independently of the closed TOML schema.

| Path | One item per | Required item fields |
|---|---|---|
| `/catalog.json` | Method, including those without a recommendation | `id`, `title`, `page`, `releases` |
| `/relationships.json` | Resolved forward record from a recommended release, including labeled editorial links | `from`, `from_version`, `kind`, `to`, `reason`, `origin` |
| `/tasks.json` | Preferred or provisional task | `id`, `label`, `page`, `entries`, `capabilities` |
| `/taxonomy.json` | Vocabulary term or capability | `dimension`, `key`, `label`, `definition`, `synonyms`, `phrases` |

- **Catalog.** Each `releases` item contains `version`, `format`, `status`, `withdrawn` (boolean including later notices), `page` and `download` (exact release paths). For formats 1.3 and 1.4 include both validation dates under their exact field names in each release item, preserving empty strings. When recommended, include `recommended` (version), `summary`, `classification` and any `discovery`, `capabilities` and `randomness` tables as JSON objects reflecting that release. Otherwise use the last published title and omit recommendation-specific fields.
- **Relationships.** `from` and `to` are method IDs. `origin` is `declared` or `editorial`. Include `to_version` only for pins. Copy `conditions` and local `sources` IDs when present. Resolve citations against the declaring release. Generate inverse navigation from this list. Exclude suggestions. Exact historical files retain all older declarations.
- **Tasks.** `entries` lists recommended method IDs after synonym resolution. `capabilities` lists registered key names for the task.
- **Taxonomy.** `dimension` is `task`, `domain`, `technique`, `input`, `tag` or `capability`. `key` is the preferred ID or capability name. `synonyms` lists equivalent identifiers and `phrases` lists search strings. For capabilities include `tasks` listing applicable preferred task IDs. For provisional terms include `"provisional": true` in the data model and use the raw ID as the fallback label with a pending-definition notice.

Sort methods and tasks by ID, terms by dimension and key, edges by source ID, kind and target ID, and release lists by numeric version components. Preserve source array order in copied fields. Serve snapshots consistently with the HTML pages. A client can load the catalog, narrow by task and capability, follow related IDs and fetch only selected versioned downloads.

#### Suggested implementation sequence

Start with ID resolution, backlinks and task pages. Add phrase search, synonyms, machine indexes and editorial reports. Use registered capabilities for filters and comparisons. Add suggestions and graph navigation once enough entries are connected. Evaluate semantic retrieval against missed queries before adopting it. A static build can derive all views from the same validated snapshot.

## 10. Validator implementation guide

1. Decode bytes strictly and parse TOML with source locations. Stop if parsing fails. Report an unsupported format separately from invalid 1.4 content.
2. Validate the closed root and nested records. Reject wrong types before checking values. Collect independent errors in one pass where practical.
3. Build per-array symbol tables. Detect duplicates before resolving any references. Skip dependent checks when a malformed field prevents a reliable decision.
4. Derive the expected filename and URLs from the validated header. Report a known local basename mismatch separately from a malformed URL. Evaluate local conditions, numeric bounds and fixture syntax. Build reverse indexes by operation and performance scenario. Check coverage, evidence and status rules.
5. Return the offline result. If a catalog snapshot was supplied, run catalog checks separately. Never execute downloaded instructions, evaluate pseudocode or fetch URLs during file validation.
6. Emit a machine-readable diagnostic per finding. Recommended fields are code, severity, path, message, expected, actual, line and column. Use zero-based array indices and one-based source positions. Sort by source position and then code. Resource exhaustion should return an indeterminate result rather than a false declaration of invalidity.

A practical split is a typed schema for closed records, enums and presence, followed by semantic passes for cross-record relationships. Preserve the difference between integers and floats, including 1 versus 1.0. A conversion through ordinary JSON can lose that distinction. A validator can run in linear time in file size plus references using indexed lookups, excluding optional catalog processing.

## 11. Validator acceptance tests

Start each test with an unmodified copy of Appendix A. Mutate only the indicated data. A negative test may produce additional findings. The named codes are suggested diagnostic categories.

| Change | Expected outcome |
|---|---|
| No changes | Valid draft offline. Publication and license eligibility remain separate checks. |
| Remove aliases and tags | Valid |
| Add an unfamiliar well-formed domain ID | Valid |
| Change format to quoted 9.9 | Unsupported format for a 1.4-only reader |
| Set format to the number 1.4 | Invalid type |
| Remove format_url | Missing required field |
| Remove the final slash from format_url or change its edition to 1.0 | Invalid format URL |
| Omit canonical_url from the draft | Valid offline, ineligible for publication |
| Remove canonical_url and set status to withdrawn with a withdrawal explanation | Missing canonical URL |
| Replace canonical_url with the current download or release HTML route | Invalid canonical URL |
| Change version without updating canonical_url | Release mismatch |
| Change the host, use HTTP, append a query or fragment, or encode a hyphen as %2D | Invalid canonical URL in each case |
| Rename the local file to notes.toml | Valid contents, filename warning |
| Supply the same bytes through an unnamed stream | Valid, no filename warning |
| Publish under an unversioned filename | Reject publication |
| Change one comment on a previously published release without changing version | Reject replacement despite valid file syntax |
| Use a syntactically valid 64-character spec.id and regenerate its URL and filename | Valid |
| Repeat with a 65-character spec.id | Reject file |
| Use a 65-character ID in relations[].entry | Reject file |
| Use a syntactically valid 64-character classification tag | Valid |
| Propose hnsw as a new ID with matching URL and filename | Valid syntax, reject at naming review |
| Change ID to radix-2-fast-fourier-transform and version to 1.10.3, derive both name and URL correctly | Valid, filename radix-2-fast-fourier-transform-1.10.3.toml |
| Remove quotes from updated | Invalid type |
| Set updated to quoted 2026-02-29 | Invalid date |
| Add assessment.rating | Unknown key |
| Set strengths to an empty array | Empty array |
| Duplicate the operation record | Duplicate ID |
| Add randomized alongside deterministic | Conflicting properties |
| Add approximate in place of exact | Missing accuracy and qualifying check |
| Add a valid [randomness] table to a deterministic 1.4 entry | Forbidden field |
| Omit [randomness] from a randomized 1.4 entry | Missing required table |
| Use an unknown result_correctness, runtime_guarantee, space_guarantee, failure_detection, reproducibility or error_configurability value | Invalid enum |
| Repeat a randomness_phase or failure_recovery value or supply an empty array | Duplicate value or empty array |
| Set result_correctness to exact while classification.properties includes approximate | Conflicting classification |
| Omit contract.randomness from a randomized 1.4 entry | Missing required field |
| Set supersession to partial | Missing successor |
| Add an alternative with a distinct target, conditions but no entry | Valid if target and reason supplied |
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
| Change status to reviewed or reproduced | Invalid status in 1.4 |
| Set status to published with both dates blank | Valid offline. Actual AI testing is a separate declaration. |
| Set only independent_ai_review to "2026-12-29" | Valid offline. A successful independent implementation and review must support the date. |
| Supply a separate reproduction date key | Unknown field |
| Claim independent AI review after reading the TOML without implementing it | Reject the claim in editorial checks even if the date parses |
| Remove any validation date key | Missing required field |
| Set only human_review to "2026-12-29" | Valid, the AI review date remains blank |
| Set either review date to `"2026-1-09"`, `"20260109"`, `"01/09/2026"` or `"2026-01-09T00:00:00Z"` | Reject each. Require exactly `YYYY-MM-DD` for nonempty dates. |
| Use whitespace, an unquoted date, "2026-02-29" or a date after updated in any validation field | Reject each |
| Set status to withdrawn without withdrawal | Missing withdrawal explanation |
| Select a 1.4 draft or a release with a withdrawal notice as recommended | Reject catalog selection |

Also test the positive branches. A measured scenario becomes structurally valid with a nonempty implementation identifier, protocol, runs = 1 and a date equal to spec.updated, keeping the observation. A published scenario instead needs a sources array pointing to a complete source record. These synthetic mutations test format behavior only. Never publish invented evidence.

### Discovery and release tests

| Fixture or change | Expected outcome |
|---|---|
| Remove discovery and capabilities | Valid. No capability values inferred. |
| Supply an empty discovery table, repeat a phrase in one array or add an unknown discovery field | Reject file |
| Set returns_position to the string "true" or use a hyphenated capability key | Reject file |
| Add an unfamiliar well-formed boolean key | Valid offline. Require applicable registration for publication. |
| Validate against the selected capability registry | Resolve task synonyms, check applicability and run the registry’s acceptance fixtures separately. |
| Filter for supports_arbitrary_ranges = false with a true, a false and a missing value | Only the explicit false matches |
| Add compared-with without sources or with a missing local source ID | Reject file |
| Repeat a kind and entry with a different target spelling | Reject file |
| Add a valid entry ID absent from the catalog or pin an unavailable release | Valid offline if otherwise conforming. Reject admission. |
| Two algorithms have the same alias | Show both search results. Never choose an ID from that alias automatically. |
| A uses B and B has no authored relations | B shows Used by A. B’s bytes and release number stay fixed. |
| A supersedes B and B superseded-by A with matching conditions and assessments | One oriented edge. A genuine return path fails catalog checks. |
| Publish a previously external target | Flag the referring entry for review. Preserve old bytes and accept a reviewed link-only PATCH under a new pair. |
| Change a recommendation with both pinned and unpinned incoming links | Only unpinned destinations follow the recommendation |
| Compare two permutations of the same methods with incompatible benchmarks | One canonical page. No speedup ratio. |
| Rebuild indexes after a PATCH becomes recommended | All snapshot IDs agree, old release remains listed and new links resolve |

### Route integration tests

Use a staging catalog with two releases of the same ID. Recommend the older release first. Verify both HTML pages for that recommendation, the alias redirect, the final download name and exact bytes. Switch to the newer release and verify that both immutable downloads remain unchanged. Withdraw the newer release and check that its notice appears and its bytes remain accessible. With no recommendation selected, verify a 404 from the unversioned download and an explanatory current HTML page.

## Appendix A. Complete example

The illustrative download is `sliding-argmax-deque-1.0.0.toml`. The header shows the address this draft would use if published. No live deployment is assumed. The direct scan is treated as external in this fixture. The performance scenario estimates capacity without claiming a measured runtime.

```toml
[spec]
format = "1.4"
format_url = "https://algspec.org/formats/1.4/"
id = "sliding-argmax-deque"
version = "1.0.0"
canonical_url = "https://algspec.org/specs/sliding-argmax-deque-1.0.0.toml"
title = "Earliest sliding maximum with a monotonic deque"
summary = "Report the earliest index of a maximum in each complete fixed-width window."
status = "draft"
independent_ai_review = ""
human_review = ""
language = "en"
updated = "2026-12-30"
authors = ["OpenAI GPT Astra 6.3 (medium)", "Carlos Reyes"]
license = "CC0-1.0"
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

[discovery]
problems = ["Find the first occurrence of the highest value in each moving window"]
search_terms = ["rolling peak location", "sliding window maximum index"]
common_applications = ["Sensor monitoring", "Time-series analysis"]

[capabilities]
supports_arbitrary_ranges = false
returns_position = true

[assessment]
applications = ["Track peak sample positions in fixed-rate sensor streams."]
avoid = ["Use a scan for a single window or a range index for arbitrary query intervals."]
strengths = ["Consumes input once and preserves the earliest tie."]
drawbacks = ["A single arrival can evict a full window of candidates."]
implementation = "moderate"
difficulty_reason = "The strict comparison and expiration order are easy to get wrong."
failure_modes = ["Removing equal values loses the earliest winner."]
supersession = "unknown"

[[relations]]
kind = "alternative"
target = "Direct scan of each window"
reason = "A scan needs no candidate deque but revisits overlapping samples."
conditions = "Consider a scan for a single window or very small widths."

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
space = "O(min(n,k) + 1) live words. A ring preallocated for k pairs reserves O(k) words."
reason = "Each item enters once and leaves at most once. At most k candidates survive."

[[costs]]
operation = "scan"
worst = "O(n + 1) with on-demand storage, or O(n + k) with eager initialization"
typical = "O(n + 1) with on-demand storage. Eagerly initializing k slots adds O(k)."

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
