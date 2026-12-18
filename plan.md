# Asgard Massage website rebuild plan

## Purpose

Rebuild the public Asgard Massage website as a lightweight, multi-page static HTML site that makes the prospective client the hero, uses the current live brand assets, maintains the existing booking and gift-certificate integrations, and is ready for GitHub source control and Netlify publication.

## Information and content source

The current public website is the source for business content, service descriptions, team directory, booking and gift-certificate links, phone number, address, logo, photography, and video archive. Rewritten copy will clarify the real source material for people and search or LLM systems without creating unsupported medical or operational claims.

## Design system

**Design movement.** Pacific Northwest wellness clarity: a fresh, spacious local-care site built around Asgard’s inherited sailboat mark and layered ocean blues.

**Core principles.** The site stays calm rather than precious, client-led rather than company-led, clear rather than modality-heavy, and concrete about the next action.

**Color philosophy.** The original sailboat mark provides the palette: Asgard Ocean Blue `#006CA8` owns primary calls to action; Deep Navy `#283C64` provides grounded contrast; Wave Blue `#3C78C8` and pale blue create motion and open space. White and cool gray protect the logo’s clarity.

**Layout paradigm.** A waterline journey rather than centered card stacks: full-width visual moments, offset content blocks, generous open intervals, a small proof band, and a persistent conversion path.

**Signature elements.** A sailboat-logo header, thin layered wave dividers, and carefully cropped inherited massage photography. The current heart mark is a secondary care motif only.

**Interaction and animation.** Navigation, buttons, and disclosure panels respond quickly and subtly. Motion is limited to gentle entrance transitions and header state changes; `prefers-reduced-motion` disables nonessential motion.

**Typography.** A clear, humanist system sans stack supports scanability. The authentic logo remains an image asset. Large headings use a strong but approachable weight; body copy is relaxed, short, and plainspoken. Desktop headline wrapping stays natural. Only on the mobile homepage, the hero promise is deliberately composed as two semantic lines—“Get back to” and “feeling like yourself.”—with the type scale reduced only as needed to keep the second line inside narrow phone viewports.

**Brand essence.** Customized local massage care that helps Arlington-area clients feel like themselves again. Personality: reassuring, capable, down-to-earth.

**Brand voice.** Direct and supportive: “Get back to feeling like yourself.” “Tell us what needs attention. We’ll help you choose a next step.”

## Static site and URL architecture

The published website will use semantic, pre-rendered HTML with directory-style canonical pages. Every preferred public page is an `index.html` inside its own route folder, so it is served at a trailing-slash URL:

- `/`
- `/services/`
- `/wellness-massage/`
- `/deep-tissue-massage/` (first phased sub-service release)
- `/sports-massage/`
- `/prenatal-massage/`
- `/swedish-massage/`
- `/float-therapy/`
- `/infrared-sauna/`
- `/medical-massage/`
- `/wellness-program/`
- `/meet-the-massage-therapists/`
- `/about/`
- `/first-visit/`
- `/reviews/`
- `/gift-certificates/`
- `/contact/`

Each page uses the same directory-style paths in the header, footer, body links, XML sitemap, Open Graph URL, and self-referencing canonical. Internal links remain relative to their route so the static build also works from a subdirectory preview.

Netlify Pretty URLs is the trailing-slash normalizer. It redirects requests such as `/services` to `/services/` and standardizes `.html` paths. Explicit forced 301 rules will preserve the current temporary `.html` files and useful old WordPress pages, including published therapist-profile paths, the historic team routes, and the booking page. Obsolete old plugin/tutorial and test URLs will remain absent so that Netlify returns a genuine 404 rather than redirecting them to irrelevant content.

## Search, social, and schema markup

`https://asgardmassage.com/` is the intended production origin. Every canonical page will contain its self-referencing absolute canonical URL plus matching `og:url`; titles and descriptions are per-route and already embedded in initial HTML. The homepage HTML title exactly inherits the current live browser title, `Deep Tissue, Sports, Swedish Massage for Arlington, Marysville, Smokey Point, Stanwood WA`; its newer branded Open Graph and Twitter titles remain separate social-card copy. The sitemap contains only those 17 canonical production URLs. The Netlify staging address remains blocked from indexing until the owner authorizes a domain cutover.

The homepage will publish a shared `HealthAndBeautyBusiness` entity with the production `@id` `https://asgardmassage.com/#business`. Every public page will receive a static `WebPage` graph referring to that entity, while the home page also provides `WebSite` markup. About, Contact, Services, and the therapist directory can use a more specific page type where it accurately describes visible content. Deep Tissue Massage is the first sub-service release. The owner has approved a second release for the currently confirmed Sports Massage, Prenatal Massage, Swedish Massage, Float Therapy, and Infrared Sauna routes; each will add a page-specific `Service` object and avoid unapproved clinical, health, injury-treatment, performance, detoxification, or guaranteed-result claims. The Infrared Sauna page will remain limited to confirmed availability and a call-for-details path until operational details are confirmed. `Person`, FAQ, opening-hours, price-range, geo, and image fields will be added only after the corresponding current business information is confirmed. Third-party Google, Mindbody, Yelp, and similar review ratings will never be placed in `AggregateRating` or review schema.

## Project structure

- `docs/index.html`: BrandScript homepage and primary booking path.
- `docs/<route>/index.html`: Canonical trailing-slash content pages.
- `docs/404.html`: Real not-found response, marked `noindex`.
- `docs/_redirects`: Permanent legacy and `.html` redirects for Netlify.
- `docs/assets/`: Selected inherited logo and approved source imagery used by the public build.
- `docs/site.css` and `docs/site.js`: Shared accessible presentation and navigation behavior.
- `docs/manus-routes.json`, `docs/sitemap.xml`, and `docs/robots.txt`: Crawl and route declarations for the static site.
- `netlify.toml`: Static deployment, headers, and cache policy.

## Technical approach

The site uses semantic static HTML, responsive CSS, and dependency-free JavaScript. It retains direct external links to the existing Mindbody booking experience and Locbox gift certificates. No contact form will be added until a validated form integration and delivery destination are available. The full preserved source library stays outside the public deployment directory; only approved current-site assets are copied into `docs/assets/`. The supplied evergreen reception photo will replace the Contact hero’s generic service image, support the homepage Membership card, and fill the Wellness Program’s “Why consistency helps” visual at a defined 4:3 proportion instead of leaving a partial generic-massage crop and dead space. The supplied float-tank photo will support a factual Float Therapy feature on Services. The supplied Christmas reception photo is a seasonal asset and remains out of evergreen navigation and content until an owner-approved November–January campaign or social post calls for it. The homepage will avoid repeating similar massage close-ups in consecutive panels: its care-plan section may use one massage-session photo, its Membership section will use the actual Asgard reception, and its team invitation will use the newly supplied Steffen-and-wife photo. That source will be converted once into an optimized, metadata-stripped WebP without cropping, and will replace every old `asgard-founders.jpg` use across the homepage, About page, and About social metadata. Desktop and mobile focal points will keep both faces inside the team panel and About hero. The Deep Tissue hero will use the clean text-free massage-session photo with a responsive right-focused crop that preserves the client’s face. The first Deep Tissue release will now be followed by an owner-approved rollout of the remaining confirmed Sports Massage, Prenatal Massage, Swedish Massage, Float Therapy, and Infrared Sauna pages. Each will connect through the Services hub and related service links, without duplicating another page’s purpose. Infrared Sauna copy will refer visitors to current online availability and a call for operating details rather than imply unconfirmed amenities or benefits. The Services hub will elevate the two non-massage options into equal visual cards: Float Therapy retains the approved tank photo without crop distortion, while Infrared Sauna uses a clearly labeled abstract heat visual instead of an unrelated stock or facility image. Each card links directly to its dedicated trailing-slash page. On desktop screens wider than 960px, the Services navigation entry will reveal a CSS-only, keyboard-accessible mega menu grouping Massage Care and Wellness Options with direct links to every confirmed service page and the Services hub. The focused or hovered menu stays open while a visitor tabs through its links. At 960px and below, the mega-menu panel is hidden and Services stays a normal direct link inside the existing mobile/tablet navigation.

The shared footer will use the higher-detail transparent master logo in its original full-color treatment, placed inside a compact white panel for legibility against the navy background. It will not apply a color filter that flattens the sail and wordmark into a low-detail white silhouette. This replaces the deficient pale reverse PNG on all canonical pages. The approved studio email is a human-only contact method. It must not appear in static HTML, static mail links, metadata, schema, sitemap, or publicly committed prose. Visitors will activate a keyboard-accessible “Reveal email address” control; only that activated browser session receives a visible, clickable email link. The no-JavaScript fallback directs visitors to call the studio instead. This lowers ordinary crawler and source-scraper exposure, although no client-side obfuscation can guarantee secrecy from a determined automated actor.

The supplied Steffen headshot will replace the text-only founder card on the team page. It will be converted once to an optimized, metadata-stripped WebP without source cropping, then used at the top of a third matching therapist-profile card. Steffen’s founder-and-owner copy, published license, and navy treatment remain distinct beneath the headshot, while the shared desktop and mobile grid continues to preserve readable cards.

The supplied Lori Lynn headshot will replace the existing Lori profile image on the same team page. It will be converted once to an optimized, metadata-stripped WebP without source cropping; Lori’s existing role, published description, license, accessible alt text, and white profile-card treatment remain unchanged. The responsive image rule will retain a top-aligned, face-safe framing.

The supplied Emily headshot will replace every public use of Emily’s current team-page image, including her visible profile card and the team page’s Open Graph/Twitter social-preview image. It will be converted once to an optimized, metadata-stripped WebP without source cropping; Emily’s existing role, description, license, accessible alt text, white profile-card treatment, and a top-aligned, face-safe responsive image frame remain in place.

The team page will use two optimized Emily assets with distinct purposes: a transparent WebP for the visible profile card, matching Lori and Steffen’s transparent portrait treatment, and a separate white-backed WebP only for the Open Graph/Twitter preview so social platforms render it predictably. All three profile cards will use an uncropped, bottom-aligned `contain` portrait stage over a shared pale background; responsive desktop, tablet, and mobile heights will show complete shoulders rather than using `cover` to trim them. Each card will become a full-height flex column with its license line anchored to the bottom, keeping the three license rows aligned. The featured-team heading and biographies will be written directly in Asgard’s voice, retaining only confirmed facts and avoiding “published profile describes” framing or unsupported claims.

Every dedicated service hero—Wellness, Swedish, Deep Tissue, Sports, Prenatal, Medical, Float Therapy, and Infrared Sauna—will carry the homepage-style conversion block directly below its service description: a service-appropriate offer line, two clear actions, the distinct Google and Mindbody review signals, and the local service-area line. Standard massage pages will retain the verified first-visit one-hour massage offer with booking and gift-certificate actions. Prenatal and Medical Massage will preserve their call-first scheduling paths. Float Therapy will use current online-availability language with availability and call actions; Infrared Sauna will use current-details language with scheduler-availability and call actions. No unverified Float/Sauna price, session detail, or health claim will be introduced.

Every dedicated service H1 will use a concise, service-inclusive tagline calibrated to remain at three lines or fewer across the responsive hero. A service-hero-only balanced 14ch headline measure will prevent the shared 11ch inner-hero rule from forcing unnecessary fourth lines, while still preserving a compact visual hierarchy and clear page topic for search engines.

Float Therapy and Infrared Sauna will no longer use empty single-column navy heroes on desktop. Float Therapy will use the verified Asgard float-tank photograph in a normal right-side hero figure with `contain` sizing so the tank remains intact at every breakpoint, replacing the former immediately-below duplicate tank panel. Infrared Sauna will use the existing CSS-only warm ambient/ring visual from the Services card as a clearly decorative right-side hero treatment, not an invented sauna or facility photograph. Both hero columns will stack cleanly on narrow screens and retain the established service offer, CTA, review, and location proof block.

The Float Therapy and Infrared Sauna conversion panels will use the same light homepage CTA surface and sequence as the approved reference: muted service-specific offer label plus strong value, one filled primary action and one white outlined secondary action, followed by the linked Google/Mindbody proof row and local service-area line. Their actual availability-first offer wording and service-specific destinations remain unchanged; only the visual hierarchy and button treatment are normalized.

All eight dedicated service pages will use the current home-title service-area sequence—Arlington, Marysville, Smokey Point, and Stanwood, WA—in a unique service-first `<title>`, matching Open Graph/Twitter title, natural local meta description, and WebPage schema name/description. Each page will expose a `Service` entity as the WebPage `mainEntity`, with exact `areaServed` City/Place entries for the same four communities. This is service-page local relevance and AEO entity alignment only; it does not create thin city pages or make unsupported local outcome claims.

All visitor-facing copy must read as evergreen Asgard Massage copy. No public page may describe another “live site,” staging source, current published roster, or a future production launch. When availability, therapist fit, or appointment details can change, use direct studio-led guidance such as calling the studio for the current fit or appointment options.

The homepage decision-section headline “Your body has been carrying a lot.” will use an intentional semantic break after “been” and a section-scoped wider measure, rendering as “Your body has been” / “carrying a lot.” at the approved viewport without changing other homepage or service headings.

The desktop-only Services menu will use a compact, centered two-column panel rather than the oversized left promo card plus service columns. A brief Services/overview row will sit above separated Massage Care and Wellness Options lists. The panel will have a viewport-safe width and maximum height with scrolling only when necessary, preventing horizontal clipping or a short-viewport cutoff. At tablet and mobile sizes, the mega panel remains hidden and Services stays a normal direct navigation link.

## Publication

The `docs/` directory is validated before source is committed and deployed. Netlify hosts the staged static build. Existing `asgardmassage.com` DNS will not be changed until the owner separately approves the final cutover. At that cutover, Netlify will be assigned the domain, staging robots controls will be changed to allow crawling, the production sitemap will be submitted in Google Search Console, and the active business facts and integrations will be rechecked.

## Approved Float & Sauna expansion — December 18, 2026

The owner approved implementation of the expansion strategy. Continue the existing plain static GitHub/Netlify site; do not replace its hosting or change the business-domain DNS. Add `/float-therapy-infrared-sauna/` as an eighteenth, self-canonical CollectionPage introducing both services and referencing the two existing Service entities. Keep the individual pages distinct and self-canonical, with their approved service-first local titles, fuller education, practical first-visit guides, and native expandable FAQs.

Use the requested combined heading, two equal service choices, original experience-led copy, a five-step first-float guide, sauna comparison and visit guide, a visually distinct combination inquiry, the eight Float and seven Sauna FAQs, and service-specific availability actions. Until supported separate booking destinations are verified, explain that visitors select the appropriate category within the existing Mindbody scheduler. Coordinate combinations by telephone; do not promise same-day availability, a sauna-first order, or a package.

Use authentic available images only. The small float tank photograph must remain contained at no more than its natural width; use the actual reception for studio context. Keep sauna artwork explicitly decorative until an authentic sauna photograph is supplied. No invented prices, durations, temperature ranges, equipment, inclusions, privacy rules, preparation policies, or health outcomes enter public copy. Missing business details belong in a private worksheet outside `docs`.

Connect the combined page from a homepage feature, equal Services cards, the compact desktop Wellness Options menu, individual pages, and relevant massage/membership content. Preserve the mobile direct Services link, human-triggered email reveal, full-color footer logo, no-crop portraits, existing massage offer, sitemap/redirect conventions, and staging crawl block. Validate the eighteen-page release and attempt current-platform responsive review before source synchronization and Netlify review deployment.
