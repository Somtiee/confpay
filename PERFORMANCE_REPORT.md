# Performance report

27 December 2026. Production build, Chromium at 1440 pixels, on the test computer with a local database. Real
visitors are further away, so these numbers are for comparing, not promises.

## Pages

| Page                | Server answers | Main content shown | Layout shift | Scripts | Requests |
| ------------------- | -------------- | ------------------ | ------------ | ------- | -------- |
| Home                | 7 ms           | 0.74 s             | 0            | 610 KB  | 58       |
| Sign in             | 16 ms          | 0.11 s             | 0            | 437 KB  | 44       |
| Employer: overview  | 176 ms         | 1.18 s             | 0            | 584 KB  | 74       |
| Employer: payroll   | 111 ms         | 0.77 s             | 0            | 461 KB  | 81       |
| Employer: workforce | 94 ms          | 0.53 s             | 0            | 476 KB  | 86       |
| Employer: reports   | 90 ms          | 0.76 s             | 0            | 585 KB  | 74       |
| Employer: copilot   | 97 ms          | 0.51 s             | 0            | 476 KB  | 65       |
| Employee: overview  | 97 ms          | 0.75 s             | 0            | 469 KB  | 66       |
| Employee: payments  | 155 ms         | 0.80 s             | 0            | 861 KB  | 82       |
| Employee: payslips  | 94 ms          | 0.71 s             | 0            | 469 KB  | 67       |

Sizes are compressed. No request was made twice on any page, and none kept the browser busy for longer
than 18 ms beyond what counts as smooth. The home page of the hosted site answers in 0.14 to 0.38 seconds.

## Heavy parts

- **Encryption** is the largest: files of 2.9 and 1.3 MB. They load only when someone pays, shields or
  opens an amount, never on a first visit.
- **One payment** takes 20 to 30 seconds: about 10 to encrypt, then Zama's check, the wallet and the
  blockchain. Each step is shown. People are paid one after another.
- **Unshielding** took 38 seconds.

## Lists and queries

Every list that can grow has pages. Employment records are searched and sorted in the database. Payments to
follow, sessions and memberships have indexes. 32 references do not (I-02), which has no effect on any page.

## Fixed

| Issue                                                      | Severity | Evidence                                  | Fix                      | Test                        |
| ---------------------------------------------------------- | -------- | ----------------------------------------- | ------------------------ | --------------------------- |
| A database that stopped answering left a page blank (A-02) | Medium   | Page blank for as long as the test waited | Message after 10 seconds | `patience.test.ts`, browser |

## Not measured

Slow phones, slow connections, and many people at once. The hosted database is the free plan.
