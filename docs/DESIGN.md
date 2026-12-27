# Design

## The idea

The product hides one thing, an amount, so the interface is built around one gesture: the **seal**. An
encrypted amount is a blue chip printed with made-up ciphertext. When its owner opens it, the chip wipes
away and the digits settle. It looks the same in the hero, the payslip and the pay run, and nothing else
in the interface may look like it. Agreed pay is encrypted by our server and not on chain, so it has a
plain lock and a button.

Three places follow from that:

- **Employer workspace**: a control room. Dense, a grouped sidebar, facts before decoration.
- **Employee portal**: a personal page. One narrow column, one large blue pay card, few words.
- **Copilot**: its own mark (a grid of dots) and two kinds of card, so that a suggestion never looks like
  a fact.

## Tokens and themes

- Every token in `src/app/globals.css` has a light and a dark value, chosen separately. Light is white
  layers on cool grey with shadows for depth. Dark is obsidian, where surfaces get lighter as they rise
  and carry a lit top edge.
- The device decides until someone picks a theme, which sets `data-theme` on `<html>` before first paint.
  The attribute works on any element, which is how light pages have dark sections.
- One blue. It marks the main action, the current place and progress. Green, amber and red mean paid,
  needs attention and failed, always with an icon and a word.
- Chart colours were checked for colour-blind separation on both surfaces.
- `Logo` shows the supplied black or white PNG from `public/brand`. It is never redrawn.

## Motion

| Where                                     | How                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------- |
| First screen, page changes, overlays      | CSS (`animate-enter`, `panel-in`), so it does not wait for scripts  |
| A person's tile from the list to the page | React `ViewTransition`; browsers without it just change page        |
| Cards and sections below the first screen | `AnimatedCard` and `Reveal`, once, when scrolled to                 |
| Active navigation, tabs, filters          | Shared layout (`layoutId`), one spring: `glide` in `transitions.ts` |
| Counts                                    | `AnimatedNumber`. Never for token amounts, which must stay exact    |
| Payment stages                            | `usePlayback`, for demonstrations only                              |

People who ask for less motion get the finished state: `MotionConfig` covers Motion, a media query covers
CSS, and `useReducedMotion` in `components/motion` covers what is rendered.

`TransactionTimeline` draws the six stages of a payment from a `current` value. A real payment must pass
its real state. Only the public demonstrations may drive it with a timer.

## Sample data and unfinished modules

- Invented people and amounts live in `components/showcase/sample-data.ts` and nowhere else.
- Anything that shows them sits in a `SampleFrame` or beside a `SampleTag`. The dashed edge is used for
  nothing else.
- No simulated transaction has a hash or an explorer link.
- Signed-in pages lead with the real state, even when it is empty. An example comes after it, labelled.
- An unfinished module says what works and what does not in a `DevelopmentNotice`, and is marked Preview
  in the navigation (`status: "planned"` in `src/config/modules.ts`).

## Small screens

Navigation moves to a bar at the thumb with four destinations and a drawer. Dialogs rise from the bottom
edge. Tables become lists, tabs scroll inside their own box, and controls are at least 44 pixels where
fingers use them. The bar and the drawer respect the safe area.

## Components

| Component                                       | File                                                |
| ----------------------------------------------- | --------------------------------------------------- |
| AnimatedCard                                    | `components/motion/animated-card.tsx`               |
| DashboardHeader                                 | `components/product/dashboard-header.tsx`           |
| ResponsiveSidebar, MobileNavigation             | `components/workspace/`                             |
| FinancialMetricCard, PayrollActivityChart       | `components/product/`                               |
| TransactionTimeline, TransactionCentre          | `components/product/`                               |
| ConfidentialAmount, PaymentStatusBadge, PayCard | `components/product/`                               |
| CopilotMessage, CopilotActionCard               | `components/product/`                               |
| ApprovalPanel, NotificationCentre               | `components/product/`                               |
| WalletConnectionButton                          | `components/marketing/wallet-connection-button.tsx` |
| NetworkStatus, NetworkIndicator                 | `blockchain/network-status.tsx`                     |
| Animated modal and drawer                       | `Dialog` and `Sheet` in `components/ui/`            |
| EmptyState, SkeletonLoader                      | `components/ui/`                                    |
| PayrollStudio, SchedulePlanner, MonthCalendar   | `features/payroll/`                                 |
| RunProgress, RunPayments, ImportPanel           | `features/payroll/`                                 |
| WorkforceDirectory                              | `features/workforce/directory.tsx`                  |
| Copilot Console, CardView, CopilotHints         | `features/copilot/`                                 |
| CopilotWorkspace, the public demonstration      | `features/copilot/copilot-workspace.tsx`            |

`components/ui` knows nothing about the product, and ESLint enforces it. The studio, planner and
directory take their data as props, so the public demonstration and the signed-in pages use the same
code.
