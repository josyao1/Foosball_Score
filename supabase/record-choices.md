# Featured record choices

Apply `migrations/20261130072732_foos_record_choices.sql` before releasing the Records Backlog tab. This additive table has ten fixed rows. It follows the shared league editor model used by weekly settings: anonymous and authenticated clients can read the choices and update only the revision, game and record value. Clients cannot insert/delete records or change their identity. Saves compare the expected revision so a stale editor cannot silently replace another choice.

The UI offers only games tied for the current all-time Scorigami record. A saved choice applies only while both its record value and its game still qualify; otherwise selection is automatic. Rivalry-filtered discoveries stay automatic. Most-special-goals automatic selection avoids the games actually featured by the other cards, while an explicit special-goal pick takes precedence. No game data or record calculations are changed.

`record-choices-check.sql` verifies read/update access, stale writes, denied insert/delete/identity writes, and nonnegative record values in a rolled-back transaction. Run on an isolated database seeded with this migration. Frontend tests cover persistence, reset, stale picks, tie preservation, filtered views, and the Backlog interaction.
