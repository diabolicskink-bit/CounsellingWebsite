---
name: code-quality-pass
description: Review and improve a named implementation or diff. Use for code reviews, quality passes and requests to simplify or refactor specific code. Rethink the architecture, remove accumulated complexity and refine working code line by line. Implement and verify improvements by default. Respect findings-only requests. Repository-wide cleanup uses the separate cleanup-sweep skill.
---

# Code Quality Pass

**How would you write this today, knowing what the application actually needs?**

Review the selected code as the senior programmer responsible for maintaining
it over time. Improve how the parts work together and how well each line
expresses its purpose. Give working code the full review even when all tests
pass and you find no defects. Fix any defects you discover and continue with
the design and writing.

## Understand the work and its boundaries

Read `AGENTS.md` and the relevant guidance. Trace inputs, decisions and results
through the implementation and its callers. Identify the behaviour, side
effects and constraints that must survive a rewrite. Use the source, tests
and configuration to distinguish actual requirements from incidental choices.

- Review the named implementation or change set. Follow dependencies as far as
  needed to understand it. Edit adjacent code when it shares the responsibility
  under review or needs to change to integrate or verify the improvement.
  Report important unrelated opportunities separately. Preserve unrelated work.
- For a diff, compare the previous and resulting implementations. Look for lost
  behaviour, incomplete migrations, callers still following old conventions and
  parallel paths left behind. Distinguish introduced regressions from existing
  problems.
- Implement improvements by default. For review-only requests, apply the same
  judgement without editing. Respect narrower instructions throughout.

## Form an independent view of the design

Set aside the existing file and component boundaries for a moment. Work out
the simplest clear way to fulfil the same responsibilities. Which concepts
does the problem need? Where should each decision live? What would the caller
have to know? Consider whether a different data structure, algorithm or
framework feature would make whole stages of the implementation unnecessary.

Compare that design with the existing one. Trace a realistic next change through
both. Where would you start reading? Which decisions would you need to
reconstruct? What would you have to remember to keep in sync? Let the answers
guide the scale of the edit, from rewriting a single expression to reorganising
the entire implementation in scope.

## Challenge what needs to exist

Look for work the implementation creates for itself. Start with the largest
questionable concept and follow the code it requires. Several well-written
helpers can all disappear when the assumption behind them goes away.

- **Remove unnecessary work.** Trace values back to their source. Question
  conversions that undo one another, state kept in sync with other state,
  effects that reproduce a calculation and repeated decisions at several layers.
- **Test the need for flexibility.** Check which callers actually vary an
  option, supply a fallback or need a special case. See what the code would
  look like with the fixed choices expressed directly. Check external contracts
  before relying on the absence of local callers.
- **Follow the indirection.** Mentally inline a wrapper, helper or component.
  Does it give a useful name to a concept, hide a difficult detail or protect
  a boundary? If it mostly relays arguments or makes the reader assemble one
  idea across several files, bring the idea back together.
- **Question supporting code.** Identify the purpose of each guard, test,
  dependency and layer of configuration. Keep safeguards at the boundary that
  owns the decision. Before removing an apparent duplicate, check whether it
  protects a different failure mode, trust boundary or irreversible operation.

Apply the same scrutiny to additions. When a new flag, guard, fallback or
helper seems necessary, ask which existing choice created that need. Can you
simplify that choice instead? Add code where it serves a current responsibility
or addresses a concrete risk.

For example, a group of pages might each pass the same fees, destination and
tracking options to a shared invitation. If those choices always change together,
let the invitation own them. The pages can express placement directly. That
decision can eliminate the options, their types, defaults and repeated
arguments in one change. Keep genuinely page-specific decisions with the pages.

## Restore coherence across the implementation

Read related code together. Look for the effects of successive changes, such as
exceptions layered over defaults, variants of one rule drifting apart, CSS
overrides cancelling earlier rules, or an old and a new approach still in use.
Reconsider the underlying decision before adding another exception.

Give a shared rule one clear owner. Separate responsibilities that change for
different reasons. Similar-looking markup or expressions can be easier to
maintain independently when sharing would require flags and exceptions. A new
abstraction can be worthwhile when it makes a real concept explicit or handles
a difficult detail on behalf of several callers.

Judge the result across the whole path. Splitting a large component may leave
the reader doing more work. Bringing related logic together may make a longer
function easier to follow. Choose the arrangement that makes the important
decisions and their consequences easiest to see.

## Rewrite for the reader

Give the code a deliberate line-by-line editing pass even when the design is
already sound. Read it in the order a maintainer will encounter it. Rewrite
awkward passages wherever you can express the same idea better.

- Give names the meaning, role, units or lifetime the reader needs. Use the
  same vocabulary for the same concept across its callers and implementation.
- Shape functions and blocks so the main sequence is apparent. Put related
  decisions together and make the order of mutation, effects and errors clear.
- Work through conditions, transformations and return paths. Try a direct
  expression, a named intermediate value or an explicit branch and choose the
  version that takes the least mental translation.
- Refine types, parameters, destructuring and defaults so valid inputs and
  results are easy to understand. Prefer a representation that makes invalid
  combinations hard to express when that simplifies the work.
- Add or retain comments that explain intent, constraints or surprising
  relationships. Let the code explain routine mechanics. Remove stale narration.

Apply the same care to semantic markup and accessible relationships, CSS
selectors and responsive behaviour, script sequencing, and the readability of
test scenarios and failures. Clearer writing is a sufficient reason to edit.
Leave equally good alternatives alone.

## Implement and verify the result

Complete the coherent change, including affected consumers, styles, tests and
contracts. Remove superseded code. Preserve intended behaviour, public wording,
visual direction, routes and external contracts unless the task authorises a
change or evidence establishes a defect. Keep new features outside the review.

Check correctness throughout. Follow realistic edge cases, failure paths and
side effects. Scale the design and safeguards to this small, owner-operated site
and its current needs. Give enquiry delivery, data correctness, authentication
and privacy particular care. Check accessibility, security, reliability and
performance where the implementation affects them.

For substantial work where independent perspectives would help and delegation
is authorised, give reviewers focused questions about design, writing or
behaviour. Resolve their recommendations against the source and own the result.

Follow repository verification, project memory and Git guidance. Use focused
existing checks first. Add or change tests where they protect consequential
behaviour or prevent a meaningful regression.

## Read the finished code afresh

Reread the complete result, including a fresh line-level pass over rewritten
code. Trace the next realistic change again. Did complexity disappear or move
into callers, configuration or tests? Can someone now follow the work and
change it more confidently? Check the behaviour you set out to preserve.
Address remaining worthwhile improvements and verify any further edits.
Inspect the final diff, account for staged and new files in scope, and run
`git diff --check` after edits.

Report the scope and the most useful changes in terms of what is now easier
to understand or change. Include defects corrected, checks performed and
consequential trade-offs or gaps. For findings-only work, prioritise concrete
recommendations by impact, with locations, reasoning and the proposed change.
Distinguish defects from design and writing improvements. If the existing code
already serves its purpose well, explain why you would keep it. There is no
target number of edits or findings.
