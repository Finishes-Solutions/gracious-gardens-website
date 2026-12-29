# Gracious Gardens EB-5 website

Azure Static Web Apps serves `site/` as written. The GitHub Actions workflow tests the static files before uploading a pull request preview or deploying `main`. The tests are development dependencies only.

## Preview locally

Run `node tests/serve.mjs` from the repository root with Node 22 or newer. Open [localhost:4173](http://localhost:4173/). The preview uses the site’s redirects, error page and security headers. It skips Google Analytics on loopback addresses. Refresh after edits and restart the server after changing routes.

Open [the building viewer](http://localhost:4173/#building) to rotate the daylight model or play a 20-second orbit. Choose **Explode building** to lift the roof and separate the three furnished floors. Click a floor or its label for the apartment list. Closing the explorer returns to the separated floors. Choose **Reassemble** for the exterior. The exterior follows the supplied renderings and the cutaway uses Building 1’s layouts and apartment numbers. The transition between the two is illustrative. The exterior shell, grounds and staging are approximate. Browsers without WebGL 2 or JavaScript show the courtyard rendering. Reduced motion turns off automatic camera movement and leaves the tour available on demand.

## Explore the apartments

In the explorer, drag or use the arrow keys to rotate a plan. The scroll wheel zooms toward the pointer. On touch screens, pinch or use the zoom buttons. **Top view** keeps the current magnification. **Reset camera** restores the initial view.

Open [the furnished layouts](http://localhost:4173/#apartments) or [the building map](http://localhost:4173/#apartments/site). Select a building to separate its three floors, select a floor, then pick an apartment. **Step inside** opens a first-person view. Drag to look around. Click or tap the floor or the corner map to walk around obstacles. Selecting a window or furniture approaches the nearest reachable spot. Use a room button to jump to that view. The thumbstick, held arrows and WASD support continuous walking. A quick arrow tap takes one step. Reduced motion makes point-to-point moves instant. Links to individual floors and rooms work directly, including [Building 4, first floor](http://localhost:4173/#apartments/floor/4/1) and [Apartment 412](http://localhost:4173/#apartments/unit/412).

The apartment explorer uses the supplied reference compilation, Gracious Gardens Apartment Plans. Page 4 (ADD-4) provides the 219 numbered addresses and 11 accessible designations. Page 1 flags a conflict with the 220-unit phasing and code documents. Confirm the final count with the project team before publishing it. The three permit sets on pages 7–18 govern layouts and rentable areas. The January furniture studies on pages 19–24 inform staging. Furniture, finishes and outdoor views are illustrative. The source compilation stays outside the public directory.

`site/assets/housing.js` maps addresses to layout types. The model combines those six layouts with the stair cores and exterior shells. The explorer loads its local Three.js r180 module on demand. After editing geometry or finishes, run `node tests/render-plans.mjs` with the test dependencies installed. This regenerates the overhead maps and static fallback views in `site/assets/plans/` from the models in Chrome. No network access is needed.

The interior uses local, optimized [Poly Haven CC0](https://polyhaven.com/license) material maps from [Laminate Floor 02](https://polyhaven.com/a/laminate_floor_02), [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks), [Rough Linen](https://polyhaven.com/a/rough_linen), [White Plaster 02](https://polyhaven.com/a/white_plaster_02) and [Marble 01](https://polyhaven.com/a/marble_01). The lighting environment uses [White Home Studio](https://polyhaven.com/a/white_home_studio).

On desktop, the viewers draw up to two pixels per CSS pixel on each axis, with a total budget of 4096 × 2160 pixels. The walkthrough keeps the full-resolution color image and filters the soft shadows separately. Touch-only devices and devices reporting less than 4 GB of memory use the compact textures. Data Saver also skips the additional material downloads.

Desktop finishes add [White Oak Veneer](https://polyhaven.com/a/white_oak_veneer), [Marble Rock 02](https://polyhaven.com/a/marble_rock_02), [Grey Roof 01](https://polyhaven.com/a/grey_roof_01), [Dark Brick Wall](https://polyhaven.com/a/dark_brick_wall), [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) and [Leafy Grass](https://polyhaven.com/a/leafy_grass) from Poly Haven. Neutral detail maps preserve the model’s color choices. All maps are served locally.

The sky uses [Kloofendal 38d](https://polyhaven.com/a/kloofendal_38d_partly_cloudy_puresky). The window view and reflections use a generated panorama of oaks and open pasture. It is not a photograph of the site. The rooms also use [Brown Leather](https://polyhaven.com/a/brown_leather), [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone) and [Qwantani Sunrise](https://polyhaven.com/a/qwantani_sunrise) for fabric and art. These backgrounds illustrate daylight and scenery.

The local woodland texture sheets combine orthographic renders of Poly Haven’s CC0 models `fir_tree_01`, `pine_tree_01`, `jacaranda_tree`, `island_tree_01`, `tree_small_02`, `fern_02`, `flower_ursinia`, `grass_bermuda_01`, `shrub_02`, `shrub_03` and `shrub_04`. The exterior view uses only the broadleaf trees to suit Waller, so the fir and pine tiles stay unused. The cars and nearby tree trunks use procedural geometry.

The aerial and courtyard renderings in `site/assets/photos/` keep the supplied buildings, windows, parking and pond. The trees and land behind them were edited to show oaks and pasture. Each rendering is served at 800, 1600, 2560 and 3840 pixels wide, resized from 5056 × 3392 originals kept outside the repository. Replace all four sizes together if the architect issues new renderings. The building outline on the aerial is traced over the same crop.

## Try augmented reality

Choose **View in AR** from a layout or room. The mobile link opens the furnished cutaway at 1:20 scale in [Apple Quick Look](https://webkit.org/blog/8421/viewing-augmented-reality-assets-in-safari-for-ios/) or [Google Scene Viewer](https://developers.google.com/ar/develop/scene-viewer). The native viewer handles camera permission. On a computer the preview generates a QR code for the selected apartment locally with qrcode-generator 2.0.4 (MIT). The website does not preload the AR models.

For a phone preview, start the server with `PHONE_HOST=192.168.1.25 node tests/serve.mjs`, substituting the computer’s own private IPv4 address. This serves the public site files on that interface and loopback, disables analytics and uses the network address in QR codes. Connect the phone to the same network. For release testing, check placement and scaling on physical iOS and Android devices at an HTTPS preview URL. A native viewer may block a local HTTP model download.

Regenerate the 12 pairs of GLB and USDZ files after changes to furnishings, materials or floor plans. Run `node tests/render-ar.mjs` on macOS with Chrome, the test dependencies and the USD command line tools (`usdcat`, `usdzip` and `usdchecker`). The export validates each model with the Khronos glTF validator and the ARKit USD checker. Pass a layout code such as `C-accessible` to rebuild just that layout in both orientations.

## Check a change

Use Node 22 or newer and Google Chrome. Run from the repository root.

```sh
npm ci --ignore-scripts --prefix tests
npm test --prefix tests
```

Tests replay local pages with the configured headers and block third-party requests. They check the sitemap, canonical URLs, internal links, assets, JSON-LD, visible numbers, font loading, keyboard order, narrow layouts, disabled scripts, 404 behavior, contact events and automated axe rules. With WebGL 2 available, they also exercise the tour, floor reveal, full-screen and touch navigation, interrupted walks, rotation and fallback after context loss. Manually check photo contrast and keyboard focus as well.

For a cold-load comparison, use the local preview in Chrome with the cache disabled, 4 Mbps download speed and 80 ms latency. Take the median of three runs at 390 × 844 (3×, touch) and 1440 × 900 (2×, desktop). Measure the homepage through the load event, the building map until its pins appear and an apartment until **Step inside** appears. The map continues loading outdoor textures after the pins appear.

The homepage requests the aerial first. The slideshow uses the gallery images in order and prepares one slide ahead during playback. Keep the gallery and slide titles in the same order. The exterior renderer loads as the building approaches the viewport or someone targets the 3D link. The map and exterior can open without the furnished plans. The cutaway and apartment explorer share the geometry in `site/assets/furnished.js`.

Run the following against the Azure preview URL before merging routing changes and again against production. The script makes read-only requests. It checks actual Azure responses, including redirect targets and the missing-page status.

```sh
node tests/check-host.mjs https://www.graciousgardens-eb5.com
```

Keep the home URL at `/` and the three secondary canonical URLs ending in `.html`. Azure evaluates the root rule before the index redirect because [the default file can match a folder request](https://learn.microsoft.com/azure/static-web-apps/configuration#specify-route-patterns). Check the bare domain separately. Its forwarding runs outside this app. The desired permanent redirect preserves the full path and query at www, including `/contact.html?utm_source=test`, `/robots.txt` and `/sitemap.xml`. A missing URL must ultimately return 404.

## Count visits with PostHog

`site/assets/visits.js` counts visits under the privacy notice and leaves out visitors who turned it off or whose browser asks not to be tracked. `api/events/index.js` checks each count, shortens the IP address and passes it to the PostHog project shared with the other company sites. The Azure settings are `POSTHOG_PROJECT_TOKEN`, `POSTHOG_HOST` and `AZURE_SITE_HOST`. Filter PostHog by `site` or `$host`. Keep the analytics section of the privacy notice true to both files.

## Maintain project information

- Keep the [floor plan comparison](http://localhost:4173/#floor-plans) in the homepage HTML so readers can compare all six layouts without opening the viewer. The tests compare each area with `site/assets/housing.js`. Keep the public guide in `site/llms.txt` in sync with the project pages and check its section links with `node tests/check-host.mjs http://localhost:4173`.
- The project lead should confirm the apartment count, construction stage and dates against current project records before updating `#project-facts` and `#project-status`. Keep the wider development separate from the apartment scope. The [April 23, 2026 announcement](https://www.finishessolutions.com/post/breaking-ground-on-gracious-gardens-a-vision-for-waller-s-future) is the source of the groundbreaking photo. [Texas registration TABS2026011197](https://www.tdlr.texas.gov/TABS/Projects/TABS2026011197) documents the apartment building scope.
- Have immigration counsel and the project team verify any change to the reported approval, TEA designation, regional center attribution, investor requirements or disclosures. Keep the application and individual petition distinct. Do not put private offering documents or records in this public directory.
- The content owner should check [8 USC § 1153(b)(5)(C)](https://uscode.house.gov/us/usc/t8/s1153/) and the published federal adjustment before January 1, 2027 and again on that date. Update `#investment-minimum` in `site/index.html`. The hero and statistics leave out the amount and its date on purpose. Change the test fixture for the reviewed amount together with the page. Keep historical dollar amounts dated and never infer a future minimum. Check Contact, metadata and social previews for stale claims.
- `#finishes-solutions` uses figures from the company’s [About page](https://www.finishessolutions.com/about-us) (25 years, 200+ hospitality and 100+ military projects) and [home page](https://www.finishessolutions.com/) (44 states). Recheck both before changing a figure. The `fs-*.webp` photos come from the company website’s approved photos. Keep the line that separates these properties from the EB-5 project.
- The hero shows a new rendering every five seconds. `pace` in `site/assets/project.js` sets the time. Keep the pause button, and leave the slideshow off for visitors who ask for reduced motion.
- Send wording changes to the regional center and securities counsel before publishing. This covers `#investor-facts`, `#investor-journey` and `#program-deadline`. Those sections leave out projected job numbers, loan terms and returns. Check the program dates against [8 USC § 1153(b)(5)(E) and (S)](https://uscode.house.gov/us/usc/t8/s1153/).
- Keep all five headers and footers in sync. If changing the booking URL, verify that the calendar lists the intended service and available times in a signed-out desktop and narrow view. Stop before submission. Keep a plain email address visible.
- For a reciprocal link from the developer’s announcement, use [Gracious Gardens EB-5 apartment project in Waller](https://www.graciousgardens-eb5.com/#project-facts). That announcement is maintained separately.

## Measure outcomes

Compare the 28 full days before and after a release, excluding the deployment day. Record unavailable measures as unknown. Never commit reports containing personal information.

1. In Search Console, submit `/sitemap.xml` if absent. Inspect all four URLs and their Google-selected canonicals. Record impressions and clicks for branded and nonbranded searches separately. Check Bing Webmaster Tools for cited URLs and AI citations where available.
2. Verify search crawler access using request logs if available. The wildcard policy in `robots.txt` allows search and training crawlers. [OpenAI search and training preferences](https://developers.openai.com/api/docs/bots) can be changed independently.
3. Check GA4 for existing events before defining conversions. The site sends `booking_click` and `email_click` with `page` and `placement`. Register any needed event-scoped custom dimensions in GA4. Keep full email links, form fields and personal information out of event parameters. Count confirmed meetings separately in Microsoft Bookings.
4. Each month record the answer and source URL returned for each of these questions. Report the number of accurate, supported answers out of six. Flag invented details separately.

| Question | Evidence to look for |
| --- | --- |
| What is being built in Waller? | Developer, location, apartment scope and dated project update |
| How many apartments are planned? | Verified scoped count or a clear statement that the count needs confirmation |
| What did USCIS approve? | Reported Form I-956F approval and a separate individual petition |
| Does high unemployment guarantee priority processing? | Distinction between visa set-asides and rural priority |
| Is December 31, 2026 a general filing cutoff? | Effective date and scope of the investment minimum adjustment |
| Can I ask a question without booking? | Correct public inbox and no sensitive documents needed for an initial inquiry |
