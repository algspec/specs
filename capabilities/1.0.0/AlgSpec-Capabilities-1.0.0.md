# AlgSpec Capabilities 1.0.0

**Companion to Algorithm Specification [1.2](https://algspec.org/formats/1.2/) and [1.3](https://algspec.org/formats/1.3/)** · 107 keys · 13 groups · 59 task IDs

Use this catalog to answer questions that change a choice of algorithm. Can a caller remove a key? Can a scan cross an input boundary? Can a query return a path as well as its length? Each key asks one question about the specified variant. Two methods can answer the same question differently even when both solve the same task.

## How to describe a method

1. Identify the method’s tasks in `classification.tasks`. Resolve registered synonyms to preferred task IDs.
2. Find the relevant rows below. A matching task makes a key eligible. Include it only when the question has a meaningful answer for this variant.
3. Write `true` if the contract establishes the proposition and `false` if it rules it out. For possibility questions, one permitted occurrence establishes possibility. For guarantees, a single valid counterexample defeats the guarantee. For support questions, require a defined operation or procedure under its documented preconditions.
4. Omit a key if the answer is unknown, inapplicable or varies across modes without a single answer. Explain important qualifications in `assessment.selection_advice`. Omit the entire table if no keys remain. A search for false must never match a missing value.
5. Support nonobvious answers with an operation, invariant, cost argument or check. Classify the actual method. An imagined wrapper, optimization or replacement cannot justify a claim.

The Markdown tables below give the definitions in [capabilities.json](capabilities.json), the machine-readable registry for this edition. Use the format document for grammar, release rules and catalog admission. Keep registry version information outside individual TOML files.

### Example

For example, a conventional insert-only Bloom filter with compatible bitwise union could declare the following.

```toml
[discovery]
problems = ["Avoid reading a disk block when a key is definitely absent"]
search_terms = ["negative lookup optimization", "probabilistic set"]
common_applications = ["Database storage engines", "Web crawlers"]

[capabilities]
supports_insertion = true
supports_deletion = false
supports_incremental_construction = true
false_positives = true
false_negatives = false
requires_original_keys = false
supports_merge = true
```

Here `false_positives = true` means a false positive is possible. It gives no rate. The negative claim about false negatives assumes valid construction and supported operations. Querying with inconsistent hash settings falls outside that contract.

## Task scopes

A capitalized scope abbreviates the task IDs in its row. A lowercase ID in a capability row applies directly. Combine multiple scopes by union and remove duplicates. Scope labels are for readers only. Do not add a task to an algorithm merely to qualify for a filter.

| Scope | Task IDs |
|---|---|
| Membership | `approximate-membership` |
| Ranges | `range-query` |
| Summaries | `quantile-estimation`, `latency-monitoring`, `stream-summarization`, `distinct-counting`, `cardinality-estimation`, `set-union` |
| Ordered access | `ordered-iteration`, `ordered-map`, `range-scan`, `prefix-search`, `bitmap-indexing` |
| Cache policies | `caching`, `cache-admission`, `cache-eviction`, `cache-replacement`, `cache-management` |
| Sequences | `sorting`, `selection`, `pattern-matching`, `substring-search`, `set-intersection` |
| Keyed storage | `membership`, `dictionary`, `key-value-lookup`, `ordered-map`, `bitmap-indexing` |
| Text search | `pattern-matching`, `substring-search`, `prefix-search` |
| Graph queries | `graph-traversal`, `shortest-path`, `reachability` |
| Sets | `set-union`, `set-intersection`, `set-difference`, `symmetric-difference`, `set-operations` |
| Quantiles | `quantile-estimation`, `latency-monitoring` |
| Queues | `priority-queue`, `queue-management`, `scheduling` |
| Alignment | `edit-distance`, `sequence-alignment` |
| Connectivity | `dynamic-connectivity`, `connected-components`, `minimum-spanning-tree` |
| Network flow | `maximum-flow`, `minimum-cost-flow` |
| Neighbors | `nearest-neighbor-search`, `approximate-nearest-neighbor-search`, `spatial-search` |
| Numerical | `linear-system-solving`, `numerical-integration`, `root-finding`, `eigenvalue-computation` |
| Optimization | `optimization`, `constrained-optimization`, `linear-programming`, `integer-programming` |
| Compression | `compression`, `decompression`, `data-compression` |

## Capability directory

- [Membership and construction](#1-membership-and-construction) (6)
- [Summaries, windows and uncertainty](#2-summaries-windows-and-uncertainty) (10)
- [Ordered retrieval and selection](#3-ordered-retrieval-and-selection) (13)
- [Cache and queue policy](#4-cache-and-queue-policy) (7)
- [Input, output and working storage](#5-input-output-and-working-storage) (12)
- [Queries, updates and state](#6-queries-updates-and-state) (15)
- [Concurrent access](#7-concurrent-access) (6)
- [Text and sequence comparison](#8-text-and-sequence-comparison) (8)
- [Sets and bitmap operations](#9-sets-and-bitmap-operations) (6)
- [Graphs and connectivity](#10-graphs-and-connectivity) (9)
- [Nearest neighbors and spatial search](#11-nearest-neighbors-and-spatial-search) (4)
- [Numerical methods and optimization](#12-numerical-methods-and-optimization) (7)
- [Compression and representation](#13-compression-and-representation) (4)

### 1. Membership and construction

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_insertion` | Membership, Keyed storage, Neighbors | Can a ready structure accept another key without rebuilding the entire structure? |
| `supports_deletion` | Membership, Keyed storage, Neighbors | Can a caller remove a known present key while preserving guarantees for remaining keys without a full rebuild? |
| `supports_incremental_construction` | Membership, Keyed storage, Neighbors | Can the builder consume a single pass of arrivals without retaining or replaying the entire key set or its per-key fingerprints? |
| `false_positives` | Membership | Can a query for an absent key report presence? |
| `false_negatives` | Membership | Can a query for a present key report absence? |
| `requires_original_keys` | Membership | Must the structure retain or access stored original keys to answer queries? The query argument itself is excluded. |

### 2. Summaries, windows and uncertainty

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_merge` | Membership, Summaries, Sets | Can two compatible summaries form a summary of their union with the stated guarantees without replaying keys? Document compatibility and capacity limits. |
| `supports_weighted_observations` | Summaries, Quantiles, Optimization | Can an observation carry a weight that affects the statistic or objective without repeated submission? State the allowed weight domain. |
| `supports_retractions` | Summaries, Quantiles | Can a caller cancel a previously contributed observation while preserving the summary guarantees for the remaining observations? Automatic aging alone does not qualify. |
| `supports_sliding_window` | Summaries, Quantiles, Ranges, Text search | Can the method maintain an answer for the latest fixed number of arrivals as the window advances without recomputing it from scratch? |
| `supports_time_windows` | Summaries, Quantiles, Ranges, Cache policies | Can a caller specify a time interval whose boundaries determine which events contribute? Document which clock or timestamp governs inclusion. |
| `supports_out_of_order_events` | Summaries, Quantiles, Cache policies | Can the method honor event-time semantics when timestamps arrive out of order within a stated lateness policy? |
| `supports_error_target` | Membership, Summaries, Quantiles, Neighbors, Numerical, Optimization | Can a caller specify a numerical error tolerance that determines work or sizing under a stated error guarantee? A tuning knob with no error contract is insufficient. |
| `supports_failure_probability_target` | Membership, Summaries, Quantiles, Neighbors, Optimization | Can the caller set an upper bound on the probability of a defined failure event? Identify the event, probability space and whether the bound applies per query or across a run. |
| `returns_error_bound` | Summaries, Quantiles, Neighbors, Numerical, Optimization | Does the result include a justified numerical bound on its error for this run, with any confidence level specified? A general theorem in the documentation alone does not qualify. |
| `supports_seeded_replay` | Sequences, Summaries, Quantiles, Membership, Optimization, Neighbors | For a randomized procedure, does supplying the same seed and other documented inputs reproduce its choices within the declared execution environment? |

### 3. Ordered retrieval and selection

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_arbitrary_ranges` | Ranges | Can a caller choose any valid interval independently for each query? |
| `returns_position` | Ranges | Does the result include a position of the selected element? |
| `supports_ordered_iteration` | Ordered access, Keyed storage | Can the structure enumerate stored keys in sorted order without a separate sort? |
| `supports_custom_order` | Sequences, Ordered access, Ranges, Queues | Can the caller supply a comparison order that governs the result, subject to documented ordering laws, without first recoding the input? |
| `supports_predecessor` | Ordered access, Keyed storage | Can a query return the greatest stored key strictly less than a supplied bound, or report that none exists? |
| `supports_successor` | Ordered access, Keyed storage | Can a query return the least stored key strictly greater than a supplied bound, or report that none exists? |
| `supports_rank` | Ordered access, Keyed storage, Quantiles | Can a query return the number or fraction of items preceding a supplied value under a defined tie rule? State units and approximation guarantees. |
| `supports_select_by_rank` | Ordered access, Keyed storage, Quantiles, `selection` | Can a query return an item or value at a requested rank or quantile? Define indexing, interpolation and permitted error. |
| `supports_reverse_iteration` | Ordered access | Can an iterator emit the stored keys in descending order without first materializing and reversing the forward result? |
| `supports_prefix_queries` | Ordered access, Keyed storage, Text search | Can a caller retrieve all stored keys beginning with a supplied prefix through a defined prefix operation? |
| `supports_range_count` | Ranges, Ordered access | Can the caller request the count in a specified interval without receiving its individual records? State whether bounds are inclusive. |
| `supports_top_k` | Neighbors, `selection`, `sorting`, `heavy-hitters`, `frequency-estimation` | Can the caller request the k highest-ranked results without receiving the remaining items? Document ties, ranking direction and permitted error. |
| `supports_tie_breaking` | Sequences, Ranges, Neighbors, Queues, Optimization | Can the caller select a tie rule without changing the primary ranking? A single fixed tie rule answers false. |

### 4. Cache and queue policy

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_variable_size_entries` | Cache policies | Can one policy instance account for entries whose sizes or costs differ? |
| `supports_admission_control` | Cache policies | Can the policy reject an otherwise eligible incoming item on its merits even when space could be made for it? Rejecting oversized items alone does not qualify. |
| `supports_entry_pinning` | Cache policies | Can callers protect selected resident items from ordinary eviction until explicitly released? Explain what happens when no victim is eligible. |
| `supports_per_entry_expiration` | Cache policies | Can different entries carry independent expiration deadlines enforced by the policy? One shared lifetime set at construction is insufficient. |
| `supports_priority_change` | Queues | Can a caller change the priority of an identified live item without removing and reinserting it? State the allowed direction of change. |
| `supports_meld` | Queues | Can two compatible queues be combined into a queue containing both sets of live items without caller-side reinsertion? State what happens to the sources. |
| `supports_arbitrary_removal` | Queues | Can an identified live item be removed even when it is not the next item due for extraction? |

### 5. Input, output and working storage

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_single_pass` | Sequences, Ranges, Summaries, Text search, Compression, Sets, Quantiles | Can the method complete its result in one forward pass over each primary input without rewinding it? Report any buffering separately. |
| `requires_known_length` | Sequences, Ranges, Summaries, Text search, Compression | Must the caller supply the total number of input items before processing starts? A window width or capacity bound alone does not count. |
| `supports_chunked_input` | Sequences, Ranges, Summaries, Text search, Compression, Sets | Can the caller supply arbitrary successive chunks, including empty chunks, and obtain a result valid for their concatenation without assembling the entire input first? |
| `supports_early_output` | Sequences, Ranges, Text search, Graph queries, Compression | Can the method emit a final part of the requested answer before input or traversal ends, without later revision? Exclude provisional estimates and progress reports. |
| `preserves_input` | Sequences, Ranges, Text search, Graph queries, Numerical, Compression | Does the procedure guarantee that caller-owned input contents remain unchanged throughout execution? Exclude stream cursor movement and explicitly designated work buffers. |
| `constant_auxiliary_space` | Sequences, Ranges, Text search, Graph queries | Is worst-case auxiliary storage bounded by a constant number of machine words independent of input size and all variable parameters? Count recursion, buffers and temporary copies. Exclude input and required output only. |
| `requires_random_access` | Sequences, Ranges, Text search, Compression, Numerical | Does the method require arbitrary indexed reads from caller input? Indexing a private buffer alone does not count. |
| `supports_output_streaming` | Sequences, Ranges, Text search, Graph queries, Compression, Sets | Can the caller consume results through a sink or iterator without the method materializing the entire output? Output may begin after the input ends. |
| `supports_caller_workspace` | Sequences, Ranges, Compression, Numerical, Text search | Can the caller provide all variable-size scratch storage using a documented sizing rule? Exclude fixed local variables and final output. |
| `supports_memory_budget` | Summaries, Sequences, Cache policies, Neighbors, Optimization, Compression | Can the caller impose a working-memory ceiling that the algorithm respects with documented behavior when it cannot proceed? An asymptotic bound alone is insufficient. |
| `supports_external_storage` | Sequences, Ordered access, Keyed storage, Sets, Graph queries | Can the specified procedure operate on data larger than memory using explicit block transfers or spill files within its stated memory limit? Incidental operating-system paging does not count. |
| `supports_in_place_output` | Sequences, Compression, Numerical | Can the designated output legally occupy the same storage as a designated input under the stated aliasing rules? Document which buffers may coincide. |

### 6. Queries, updates and state

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_batch_queries` | Membership, Keyed storage, Ordered access, Ranges, Graph queries, Summaries, Neighbors | Does a defined operation accept multiple queries together and associate each answer with its query? A caller-written loop does not qualify. |
| `supports_repeated_queries` | Membership, Keyed storage, Ordered access, Ranges, Graph queries, Summaries, Neighbors | Can a prepared structure answer successive queries without reconstruction or consumption of its prepared state? |
| `supports_point_updates` | Ranges, Keyed storage, Ordered access | Can one existing value be changed by key or position while retaining query guarantees without a full rebuild? |
| `supports_range_scan` | Ordered access, Keyed storage, Ranges | Can a caller enumerate records in a specified key or position interval without scanning all preceding records? An aggregate alone does not qualify. |
| `supports_expiration` | Cache policies, Summaries, Keyed storage, Quantiles | Can the method retire contributions according to a documented age or window rule without a full rebuild or caller-supplied list of expired items? |
| `supports_checkpoint_resume` | Summaries, Text search, Ranges, Graph queries, Cache policies, Compression, Optimization, Numerical | Can the caller save specified state at a documented boundary and resume from it with the same guarantees without replaying the processed prefix? |
| `supports_bulk_build` | Membership, Keyed storage, Ordered access, Neighbors, Ranges | Is there a dedicated construction procedure for a collection of items beyond repeatedly calling the public insertion operation? |
| `supports_batch_updates` | Keyed storage, Ordered access, Ranges, Membership, Neighbors | Can one defined operation submit multiple changes with documented ordering and failure behavior? Atomicity requires a separate guarantee. |
| `supports_range_updates` | Ranges, Ordered access | Can one operation apply a change to an interval of positions or keys without the caller identifying each item? |
| `supports_capacity_growth` | Membership, Keyed storage, Ordered access, Cache policies, Queues | Can an existing instance raise its capacity while retaining current contents and guarantees? State whether it rebuilds internally. |
| `supports_duplicate_keys` | Keyed storage, Ordered access, Queues | Can distinct records with equal keys coexist and be retrieved as separate records? Replacing a value or counting occurrences alone does not qualify. |
| `supports_multiplicity` | Sets, Keyed storage, Summaries | Can the result distinguish repeated occurrences of the same item by reporting its count or preserving repeated copies? Distinct-count estimates alone do not qualify. |
| `supports_rollback` | Keyed storage, Ordered access, Ranges, Connectivity, Queues | Can a defined undo operation restore an earlier logical state without replaying the original input? State how far back it can go. |
| `supports_historical_queries` | Keyed storage, Ordered access, Ranges, Connectivity | Can a query name a retained prior version while leaving the current version available? Restoring an old checkpoint alone does not qualify. |
| `supports_atomic_batch_updates` | Keyed storage, Ordered access, Ranges, Membership, Neighbors | Does a supported batch update guarantee that either every requested change takes effect or none does on a documented failure? Exclude isolation and crash recovery unless separately stated. |

### 7. Concurrent access

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_concurrent_reads` | Membership, Keyed storage, Ordered access, Ranges, Graph queries, Summaries, Queues, Cache policies, Neighbors | Does the contract allow simultaneous queries on one prepared instance without caller-side serialization while no writer is active? |
| `supports_concurrent_writes` | Keyed storage, Ordered access, Queues, Cache policies, Membership | May multiple writers operate simultaneously on one instance under the contract without caller-side serialization? |
| `supports_concurrent_read_write` | Keyed storage, Ordered access, Queues, Cache policies, Membership, Ranges | May a reader and writer overlap on one instance without caller-side serialization under a defined visibility rule? |
| `guarantees_linearizability` | Keyed storage, Ordered access, Queues, Cache policies, Membership, Ranges | For the stated concurrent operations, can every valid history be explained by a legal sequential order respecting real-time precedence? |
| `guarantees_lock_freedom` | Keyed storage, Queues, Membership | Under the documented execution assumptions, does continued execution of pending operations guarantee system-wide progress even if individual participants stop? |
| `guarantees_wait_freedom` | Keyed storage, Queues, Membership | Does each operation complete within a bounded number of its own steps regardless of other participants’ progress under the stated assumptions? |

### 8. Text and sequence comparison

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_overlapping_matches` | Text search | Can the method report every occurrence even when two matches share input positions? |
| `supports_multiple_patterns` | Text search | Can a single search operation match a supplied collection of patterns against the same input and identify which patterns matched? |
| `supports_case_folding` | Text search, Alignment | Can the method compare text under a documented case-folding rule without caller-side transformation? Specify the character repertoire and position mapping. |
| `supports_wildcards` | Text search | Can the query contain operators that match unspecified symbols under a defined wildcard grammar? |
| `supports_edit_threshold` | Text search, Alignment | Can the caller supply an edit-cost ceiling that changes which matches are accepted or permits an above-threshold result? |
| `supports_transpositions` | Alignment, Text search | Is swapping adjacent symbols a primitive permitted edit with its own cost? Two substitutions alone do not qualify. |
| `returns_edit_script` | Alignment, Text search | Can the result include an ordered sequence of edits transforming the source into the target or matched region? |
| `returns_match_spans` | Text search, Alignment | Can each reported match identify both boundaries in the original input under a declared coordinate convention? |

### 9. Sets and bitmap operations

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_union` | Sets, `bitmap-indexing` | Does an operation produce the members present in either input under the declared set semantics? A summary that cannot recover members is insufficient. |
| `supports_intersection` | Sets, `bitmap-indexing` | Does an operation produce just the members common to both inputs? |
| `supports_difference` | Sets, `bitmap-indexing` | Does an operation produce the members of the first input absent from the second, respecting any declared multiplicities? |
| `supports_symmetric_difference` | Sets, `bitmap-indexing` | Does an operation produce the members present in exactly one input? |
| `supports_intersection_count` | Sets, `bitmap-indexing` | Can the caller obtain the intersection cardinality without requesting the intersection members? |
| `supports_disjointness_test` | Sets, `bitmap-indexing` | Can the caller request a Boolean answer to whether two inputs have no common member? |

### 10. Graphs and connectivity

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_directed_edges` | Graph queries, Connectivity, Network flow | Can the method respect edge orientation without assuming a reverse edge exists? |
| `supports_parallel_edges` | Graph queries, Connectivity, Network flow | Can distinct edges between the same endpoints be supplied without requiring the caller to collapse them? |
| `supports_edge_weights` | Graph queries, Connectivity | Do supplied per-edge costs participate in the result beyond adjacency? Capacity limits alone are a different quantity. |
| `supports_negative_edge_weights` | `shortest-path`, `minimum-spanning-tree` | Does the valid input domain include negative edge costs? State any restrictions on cycles. |
| `supports_multiple_sources` | Graph queries, Network flow | Can one invocation accept a set of starting vertices and compute a joint answer under a defined source rule? |
| `returns_path` | Graph queries, Network flow | Can the caller obtain the actual sequence of vertices or edges witnessing a reported connection? A distance alone is insufficient. |
| `detects_negative_cycles` | `shortest-path` | Does the procedure report a negative-weight cycle within a specified detection scope when one exists? Merely excluding such graphs is insufficient. |
| `supports_edge_insertion` | Graph queries, Connectivity, Network flow | Can a prepared graph accept an edge addition and retain valid query behavior without full reconstruction? |
| `supports_edge_deletion` | Graph queries, Connectivity, Network flow | Can a prepared graph remove an identified edge and retain valid query behavior without full reconstruction? |

### 11. Nearest neighbors and spatial search

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_radius_queries` | Neighbors | Can the caller request all candidates within a distance threshold under the stated recall contract? Returning a fixed number of neighbors alone is insufficient. |
| `supports_custom_distance` | Neighbors, `clustering` | Can the caller provide a distance function subject to explicit mathematical requirements? Selecting one of several built-in distances alone does not qualify. |
| `supports_query_filter` | Neighbors, Ordered access, Text search | Can a caller restrict eligible candidates by a predicate applied before final result truncation? Filtering an already truncated result can miss eligible answers. |
| `supports_self_exclusion` | Neighbors | Can a query exclude its own record by identity while retaining distinct records with equal coordinates? |

### 12. Numerical methods and optimization

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_sparse_input` | Numerical, Optimization, Graph queries | Can a documented sparse representation be processed without first expanding it to a dense array? |
| `supports_warm_start` | Numerical, Optimization | Can a caller supply a previous solution or estimate as the starting point of a new solve? Resuming a suspended run answers a different question. |
| `supports_iteration_limit` | Numerical, Optimization | Can the caller set a maximum iteration count with defined output or failure behavior at the limit? |
| `returns_feasible_intermediate` | Optimization | Can a caller obtain an intermediate candidate certified to satisfy the constraints before optimality is established? |
| `returns_optimality_certificate` | Optimization, Network flow | Can a result include independently checkable evidence that no better feasible solution exists under the stated objective? |
| `detects_infeasibility` | Optimization, Network flow | Does the procedure distinguish proven absence of a feasible solution from exhaustion of its search budget? |
| `supports_multiple_right_hand_sides` | `linear-system-solving` | Can a single prepared system solve for several right-hand sides while reusing work on the coefficient matrix? |

### 13. Compression and representation

| Key | Applies to | Meaning of true |
|---|---|---|
| `supports_lossless_round_trip` | Compression | Does decoding every valid encoded input reproduce the original exactly under the defined units of equality? |
| `supports_independent_blocks` | Compression | Can a block be decoded using only its own bytes and declared shared metadata, without decoding earlier blocks? |
| `supports_random_access_decode` | Compression | Can a caller retrieve a designated output region without decoding the entire preceding stream? Describe any required index. |
| `supports_external_dictionary` | Compression | Can an encoder and decoder use the same caller-supplied dictionary named independently of the encoded payload? |

## How to distinguish related claims

- **Merge.** Preserve the task’s union semantics. Set union collapses duplicate keys. A quantile summary combines observations with multiplicity, so two equal latencies from distinct events count twice. State any disjointness, seed, precision, capacity and error requirements. Combining two reported percentiles alone does not establish merge support. A valid merged summary may differ internally from a single-pass summary.
- **Ordered iteration.** Use the declared order, including its duplicate rules. A bitmap can enumerate set positions in increasing order. Unordered iteration followed by a caller-side sort does not qualify. Ordered iteration alone makes no promise about seeking to an interval boundary.
- **Variable-size entries.** Identify the accounting unit and explain how weight affects admission, eviction or capacity. A cache that stores differently sized payloads but charges one slot per item and ignores cost answers false. An external size-aware wrapper does not change the policy’s answer.
- **Independent dimensions.** A one-pass reader can buffer all input. A rolling window can produce early results while retaining storage proportional to its width. Neither fact establishes constant auxiliary space. A streaming classification alone establishes none of these individual claims.
- **Scope and evidence.** If several supported tasks yield conflicting answers for one key, omit the key and explain the difference in selection advice. Use the existing classification fields for execution modes and properties such as stability. Cite the relevant operation, invariant or cost analysis in the surrounding specification when the answer may surprise a reader.

| Decision | Distinction |
|---|---|
| Input and output | Single pass counts source traversals. Chunking concerns caller-supplied boundaries. Early output concerns timing. Output streaming concerns storage. A full sort can consume a stream once and delay every result. |
| State changes | Insertion adds a key. A point update changes an existing value. Deletion removes a known key. Retraction cancels one contribution. Expiration follows an automatic rule. |
| Reporting and seeking | A returned position belongs to the original sequence. Rank counts preceding items in a defined order. Selection retrieves a value at a rank. A match span gives both boundaries. |
| Error and reliability | An error target bounds magnitude. A failure probability bounds the chance of a specified event. A returned bound accompanies the computed result. Keep numeric values and assumptions in the contract. |
| Access and ordering | Multiple readers, multiple writers and mixed readers and writers are separate permissions. Linearizability concerns observable order. Lock freedom concerns the system. Wait freedom concerns each operation. |
| Cost and storage | Input preservation concerns writes. In-place output concerns legal aliasing. Auxiliary space counts scratch storage. Record the actual bounds in the complexity section. |

Related questions may imply each other. When both values are present for the same operation and conditions, flag an atomic batch guarantee paired with no batch support, negative edge weights paired with no edge-weight support, or wait freedom paired with no lock freedom. Never manufacture missing values. Review differences in scope before rejecting a claim.

## Maintaining the registry

The source of truth for automation is `taxonomy/capabilities.json` in the specs repository. Each release freezes a copy alongside its reference in `capabilities/<version>/`. Its root contains `version` and `capabilities`. Each record contains a unique `key`, a `definition` and a nonempty array of preferred `tasks`. Sort records by key and task IDs within a record in ASCII order. Keep labels, search phrases and translations separate from the stable meaning. Generate the reference rows and the capability portion of the public taxonomy from the same data.

For each addition, give a selection question, applicable tasks, a positive example and a contrasting case. Check whether an existing definition can cover the new tasks unchanged. Reuse it when possible. Avoid inverse keys, synonyms, hardware-dependent speed judgments and duplicates of classification fields. A new meaning needs a new key. Preserve retired definitions for historical releases.

Use PATCH for wording corrections that preserve truth conditions, MINOR for additive keys or task coverage and MAJOR for incompatible registry structure or restrictions on existing registrations. Never repurpose a key. Record the registry version with the catalog build. A registry update alone leaves the format version and published TOML bytes unchanged.

### Acceptance checks

| Fixture | Expected result |
|---|---|
| Register supports_merge for each Summaries task and combine two partitions containing equal latency observations | All six task IDs resolve. For quantiles preserve both observations under the stated merge guarantees. |
| Set supports_ordered_iteration on a prefix-search entry that requires a separate sort | Registration applies. A true claim fails technical review. |
| Compare two cache-eviction policies with different payload sizes, one charging slots and one charging bytes | If the first ignores all weights and costs, expect false for the first and true for the second. |
| Export supports_batch_queries for overlapping scopes | Include ordered-map once and omit scope labels. |
| Process a sequence once while copying all items into a temporary array | Single-pass can be true while constant auxiliary space is false. |
| Read a prior specification without a capability table | No capability values inferred. |
| Supply a well-formed key for an unrelated task | File syntax passes. Admission requires a matching registration. |
| Compare the reference and registry | Every key appears once in the directory tables with identical meaning and expanded task coverage. |
