# Tech Internship Radar

Internship, new-grad, and junior tech listings across Europe and North America. The page refreshes from a nightly pipeline. No account is needed.

Live site: [handcraftedbygod.github.io/tech-internship-radar](https://handcraftedbygod.github.io/tech-internship-radar/)

<p align="center">
  <img src="docs/screenshots/hero.png" alt="Internship Radar home page" width="100%" />
</p>

## What it does

The site lists open internship, new-grad, and junior roles. You can switch tracks, filter by role and hub, search, and sort by newest, company, hub, or estimated pay.

- Listings come from company job boards, public job APIs, government portals, and two community lists.
- The pipeline keeps postings from the last 7 days by default (`config/settings.json`).
- Duplicate postings are collapsed by job id.
- `FAANG`, `NOTABLE`, `EARLY`, and `PHD` badges are read from the company name or job title.
- Estimated pay is a modelled hourly band from hub, company tier, level, and discipline. It is not a salary from the listing.
- Saves and the company watchlist stay in the browser. There is no login.
- An RSS feed is available at `feed.xml`.
- Each tracked company has a page with its posting history.
- Closed roles at top-tier companies stay in a Missed it list instead of disappearing.
- A weekly report is written every Sunday.

<p align="center">
  <img src="docs/screenshots/listings.png" alt="Listing table with filters" width="100%" />
</p>

Closed roles at top-tier companies:

<p align="center">
  <img src="docs/screenshots/missed-it.png" alt="Missed it archive" width="100%" />
</p>

Company page:

<p align="center">
  <img src="docs/screenshots/company.png" alt="Company hiring history page" width="100%" />
</p>

Weekly report:

<p align="center">
  <img src="docs/screenshots/reports.png" alt="Weekly report page" width="100%" />
</p>

## Sources

Company boards: Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Recruitee, iCIMS, Workable, Teamtailor, Deel, Rippling, and Glovo.

Other feeds: Adzuna, Arbeitnow, Remotive, The Muse, freehire, AI Dev Jobs, Artificial Intelligence Jobs, Reed, Findwork, EURES, Arbeitsamt, Remote OK, USAJOBS, [vanshb03/Summer2027-Internships](https://github.com/vanshb03/Summer2027-Internships), and [vanshb03/New-Grad-2027](https://github.com/vanshb03/New-Grad-2027).

YC startups hiring come from the [yc-oss/api](https://github.com/yc-oss/api) company directory. Those rows link to the YC company page, not to a specific job.

`config/companies.json` currently lists 197 companies. `config/locations.json` lists 24 hubs.

## How it works

```
fetchers/  ->  pipeline/filter.ts  ->  pipeline/dedupe.ts  ->  pipeline/store.ts  ->  pipeline/export.ts
```

Each fetcher catches its own errors and still returns any jobs it got. One failed source does not stop the run.

The pipeline writes to SQLite, then exports JSON, RSS, company pages, and related static files. GitHub Actions runs the pipeline every night at 04:00 UTC and the weekly report on Sunday at 05:00 UTC.

The site itself is static HTML, CSS, and JavaScript.

## Configuring

- Keywords: `config/keywords.json` (matched against the job title)
- Hubs: `config/locations.json`
- Companies: `config/companies.json`
- Max listing age: `config/settings.json` (`maxAgeDays`, default 7)

Company entries look like this:

```json
{ "name": "Example Co", "source": "greenhouse", "boardToken": "examplecoslug" }
{ "name": "Example Co", "source": "lever", "company": "examplecoslug" }
{ "name": "Example Co", "source": "ashby", "companyName": "examplecoslug" }
{ "name": "Example Co", "source": "workday", "endpointUrl": "https://<tenant>.wdN.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs" }
{ "name": "Example Co", "source": "smartrecruiters", "companyIdentifier": "examplecoslug" }
{ "name": "Example Co", "source": "recruitee", "subdomain": "examplecoslug" }
```

A wrong slug skips that company for the run. The error shows up in `pipeline-summary.md`. SmartRecruiters and Recruitee postings still go through the tech keyword gate in `config/keywords.json`. Greenhouse, Lever, Ashby, and Workday boards skip that gate.

## Running locally

Needs Node 22 or newer.

```bash
npm ci
cp .env.example .env
npm run pipeline
npx serve web
```

`.env.example` currently has the Adzuna keys. The pipeline also reads `REED_API_KEY`, `FINDWORK_API_KEY`, `USAJOBS_API_KEY`, and `USAJOBS_USER_AGENT` if you set them. Sources that need a missing key are skipped.

```bash
npm test
npm run typecheck
```

## Contributing

A missing company, hub, or keyword is usually a config change. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)
