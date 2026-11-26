# Accufast: DreamsPOS orange redesign

## Look (matches the DreamsPOS export)
- Font: **Nunito** (the font used in the design). One line to change: `--font-sans` etc. in `src/index.css` + the Google Fonts link in `index.html`.
- Orange `#FE9F43` primary, navy `#092C4C`, teal `#0F9385`, blue `#165EF0`. Page `#F7F7F7`, cards white, border `#E6EAED`, text `#212B36` / `#646B72`.
- Small crisp corners (5-8px), thin borders, light shadows, grey table header band, soft-orange active sidebar row, orange focus rings.
- Dark/black primary buttons everywhere now render orange. Status badges: `.badge-success|danger|warning|info|primary`.
- Dashboard hero cards are solid colour (orange / navy / teal / blue). `KpiCard` has a `solid` prop; default is the white stat card with icon chip and "vs last month" row.
- `ChartCard`: icon chip + bold title + divider, like the design. Charts use the orange/navy/teal/blue palette.
- Long helper sentences were removed earlier; safety warnings kept short.

## New pages (illustrations are the ones from the design, in `public/illustrations`)
| Route | What |
|---|---|
| `/auth` | Sign in / Register (split layout, photo panel, Facebook / Google / Apple, remember me, confirm password, terms) |
| `/forgot-password` | Send reset link (resend timer, never reveals if the email exists) |
| `/account-recovery` | Restore access: same flow, recovery wording |
| `/auth/action` | Handles Firebase email links: reset password, verify email, **recover email (account restore)**, verify-and-change email |
| `/auth/action-done`, `/success` | Success screen |
| `/verify-email` | Waits for the verification link (auto-checks, resend timer) |
| 2-step screen | Shown at sign-in when 2-step is on (6-box code) |
| `/app/account-security` | Verify email, change email, change password (strength meter), 2-step (QR + code), auto-lock, lock now |
| Lock screen | Header lock button + idle auto-lock; unlock with password (or Google) |
| `/500`, `/maintenance`, `/coming-soon`, any unknown URL = 404 | Illustration pages |

## Firebase console setup (needed for the new flows)
1. **Authentication > Templates > Customize action URL**: `https://<your-domain>/auth/action` (otherwise Firebase's own page handles links; they still work and return to `/auth/action-done`).
2. **Authorized domains**: add your domain.
3. **2-step (TOTP)**: enable in Authentication > Sign-in method > Multi-factor (needs Identity Platform). Email must be verified first.
4. **Facebook / Apple**: enable the provider and add keys; until then those buttons show "This sign-in method is not enabled".

## Not possible / not done
- Emailed 4-digit OTP (design's OTP screen): there is no mail service in this project. Verification and reset use Firebase email links; the 6-box code screen is used for authenticator-app 2-step.
- Restoring a permanently deleted account: deletion is hard-delete in the current backend, so it cannot be undone. "Restore" here = regain access (reset password, recover changed email).
- The design's "Add New / POS" header buttons and store switcher were not added (features).

## Checked
`tsc --noEmit` 0 errors, `vite build` OK, `vitest` 353/353. Public pages (auth, forgot, success, 404, 500, maintenance, coming soon) and the cards/charts/table styles were screenshotted in headless Chrome. Pages behind login were not opened (needs a Firebase session), so check them in your environment.

## Update: full-page forms, AI Assistant, brackets
- **Auth pages** (sign in, register, forgot, verify, reset, 2-step, success) fill exactly one screen with the photo full height; spacing tightens on short windows. Checked at 1440x900, 1366x700 and 1280x640.
- **Add / Edit Product** is now a full page (header, 3 cards + packaging, footer) with no scrolling on normal screens.
- **AI Assistant**: chats sidebar, suggestion cards, cleaner bubbles, typing dots, round send button, Memory panel. Logic is unchanged.
- **Brackets**: about 280 bracketed phrases removed from visible UI text (labels, headings, options, unit names). Kept: plural "(s)", legal/marketing pages, export file headers, i18n tooling.
- Indigo accents now follow the orange theme (chart legends, badges).
