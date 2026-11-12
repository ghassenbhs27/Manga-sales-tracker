# Manga Sales Website

## What this website is

Manga Sales is an interactive way to explore Japanese weekly manga rankings from
March 2008 to the present. You can use it in three ways:

- **Look up** a specific series, volume, week, or adaptation.
- **Compare** two series or volumes.
- **Explore patterns** in sales, anime adaptations, genres, studios, and readership.

The site uses weekly Oricon sales rankings. “Total” or “recorded sales” means the
sum of the weekly records available in the dataset; it is not necessarily the
complete lifetime sales of a title.

## Start at the latest rankings

The header is the main navigation point. It contains:

- **Manga Sales**: returns to the home page.
- **Search**: searches for a series from anywhere on the site.
- **Latest**: opens the newest available weekly ranking.
- **Rankings**: opens the Rankings Explorer.
- **Browse**: opens a menu for genres, studios, and authors.
- **Compare**: opens the comparison tool, initially set to volumes.
- **Stats**: opens the dataset-wide summary page.

Most pages also use links inside tables and cards as shortcuts to related
content. For example, selecting a volume from a leaderboard opens its Volume
page, while selecting a series opens its Series page.

The home page opens on the latest available week and shows:

- Rank
- Series and volume
- Weekly copies
- Overall copies recorded for that volume

Select a title to open its Volume page. The **Previous** and **Next** buttons
move through neighboring weeks. The link below the table opens the Rankings Explorer.

## Search

Use the search box in the header to find a series:

1. Type part of a series name.
2. Wait for suggestions to appear.
3. Select a result to open its SeriesPage.

Search results can be selected with the mouse or keyboard. Press the arrow keys
to move through results, Enter to open one, and Escape to close the list.

## Series pages

Open a Series page by selecting a search result, a series name in a table, or a
series link in a leaderboard. This is the broadest page for understanding one
franchise.

### Series header

The header contains the series name, a link back to the latest rankings, and a
summary of:

- Number of tracked volumes.
- First and last tracked weeks.
- Total recorded copies.
- A **Compare** link for starting a series comparison.

### Series information

- Cover, genres, themes, demographics, authors, and synopsis.
- MAL score and member count.
- A signal comparing international interest with average sales per volume.

Anime information is hidden inside a collapsible **Anime adaptations** section
so the page does not become visually overloaded. Open it to see format tabs,
such as TV, Movie, OVA, ONA, and special, then select one format at a time.

### Series sales analysis

The sales chart shows the series’ weekly performance over time. Gold markers
identify TV and movie premieres. When several adaptations are associated with
the same week, their labels are combined or staggered to keep the chart
readable.

The anime impact card compares the first adaptation event with an eight-week
window before and after it. It is intended to show a sales change around the
event, not to prove that the anime alone caused the change.

### Volume list

The volume table lists every tracked volume. Use its sort control to organize
volumes by:

- Volume number.
- Total recorded sales.
- First tracked week.

Selecting a volume opens its detailed Volume page. Similar-series cards at the
bottom provide links to other series with overlapping genres, themes, or
demographics.

### Reading the MAL signal

The MAL signal is a comparison aid, not a quality judgment. It shows whether a
series is unusually strong in audience reception or in average Oricon sales.
For example:

- High MAL position and lower sales position: widely appreciated, but more
  modest commercially in the Japanese sales data.
- Lower MAL position and high sales position: commercially strong despite less
  international attention.

Average sales per volume is used instead of raw lifetime copies so that long
series do not automatically dominate shorter ones.

### Reading anime impact

The anime impact panel compares the eight weeks before the first adaptation with
the eight weeks after it. It reports:

- Average weekly sales before the adaptation.
- Average weekly sales afterward.
- Absolute change.
- Percentage change.

This is an around-the-event comparison, not proof that the anime caused every
change. The chart markers highlight TV and movie premieres; other adaptation
formats remain available in the expandable adaptation list.

## Volume pages

A Volume page focuses on one particular release and is useful when comparing
individual books rather than an entire franchise.

The header contains:

- A link back to the parent series.
- The volume number and series name.
- Previous and Next volume navigation.
- A **Compare** link that preselects the current volume.

The page then shows:

- First week, total recorded sales, peak rank, and weeks tracked.
- Weekly sales bar chart.
- Edition breakdown when multiple editions exist.
- Week-by-week ranking history.
- A small anime context note when its chart run overlaps an adaptation premiere.

The weekly table links each charting week to its Week page. Editions are
aggregated in the main statistics, while the edition breakdown separates
standard, limited, and special releases when more than one exists.

## Week pages

Week pages show the complete ranking for one week. The header displays the
week’s date range and provides Previous and Next week navigation.

The table gives the rank, title, and weekly copies for every listed volume.
Selecting a title moves from the weekly ranking to its Volume page. This is the
best page for answering questions such as “what sold the most that week?” or
“which titles were charting at the same time?”

## Compare

Open **Compare** from the header, or use a Compare link on a Series or Volume
page. The mode switch at the top lets you choose **Volumes** or **Series**.

To compare:

1. Choose the comparison type.
2. Search for Item A.
3. Search for Item B.
4. Use the clear button or click a selected label to change an item.

Volume comparisons use weekly release-position data and are useful for comparing
two releases from their first charting week onward.

Series comparisons use yearly totals so that series with different release dates
can be compared more fairly. Series comparisons also show MAL information,
adaptation count, first studio, and anime premiere markers when available.

The two selected items can be changed without leaving the page. Click a
selected item’s label to search again, or use the **×** button to clear only
that item.

## Rankings Explorer

Rankings is organized around four primary destinations:

- **Volumes**: highest-selling volumes, biggest single-week performances,
  strongest first observed weeks, and longest chart runs.
- **Series**: series ranked by total recorded sales or average sales per volume.
- **Audience vs Sales**: compares MAL audience ratings with recorded Oricon
  sales.
- **Anime Impact**: ranks the largest observed sales increases associated with
  anime premieres.

Use the contextual view selector to switch between a destination’s ranking
types. The **Year** selector restricts results to a calendar year, and **Show**
controls whether 20, 50, or 100 results are displayed. Rankings link directly
to the relevant Volume or Series pages.

The audience and anime views are comparative signals, not proof of quality or
causation. Anime Impact preserves the observed anime-associated sales increase
ranking and is intended for investigation alongside the underlying series
chart and adaptation information.

## Stats

Stats summarizes the whole dataset rather than ranking individual titles:

- Dataset size and date range.
- Yearly sales totals.
- All-time records.
- Genre success patterns.
- Studio success patterns.
- Adaptation rates by demographic.

The genre section focuses on tendencies rather than only total copies. It
includes median sales, average debut sales, median weeks charted, top-quarter
success rate, and anime adaptation rate.

The studio section shows how often a studio’s connected series reach the
dataset’s high-sales group, along with median MAL score and the genres where
successful series are concentrated.

The demographic section shows how frequently series tagged with a demographic
have at least one anime adaptation.

Each section is displayed as its own full-width table with a short explanation.
On narrow screens, wide tables can be swiped horizontally instead of shrinking
their columns until they become unreadable.

## Browse

The **Browse** menu provides discovery views for:

- Genres
- Studios
- Authors

Browse lists show 20 results per page. Use **Previous** and **Next** to move
through pages, and sort by total copies or MAL score where available. Select a
through pages where available. Select a row to open a detail view or the
related series. On desktop, moving between Browse and its menu keeps the menu
open briefly; on touch devices, click Browse to toggle it.

### Genres

The genre landing page ranks genres by the available summary metrics. Open a
genre to see the series associated with it, then select a series for the full
profile. Genre membership is not exclusive: one series can appear in several
genre lists.

### Studios

The studio landing page lists studios connected to anime adaptations. Open a
studio to see the associated series and adaptation information, including
available anime posters. Filters and pagination help narrow the catalogue.

### Authors

The author landing page groups series by metadata author. Open an author to see
their associated series and sales information. Multiple authors on one series
are treated as separate author associations.

## Interpreting the data

- Weekly copies are rankings data, not a complete market census.
- A missing week means no record was available for that title in the dataset;
  it should not automatically be interpreted as zero sales.
- Anime impact comparisons describe sales changes around an adaptation date.
- MAL members represent global platform interest, not Japanese purchasing.
- Genre, author, and studio labels come from metadata and may contain multiple
  categories for one series.

## Running the website locally

Start the API in one terminal:

```powershell
cd "C:\Users\ghass\Oricon Data Project"
python api.py
```

Start the frontend in another:

```powershell
cd "C:\Users\ghass\Oricon Data Project\frontend"
npm run dev
```

Then open the local frontend address shown by Vite, usually:

```text
http://localhost:5173
```

## A practical navigation guide

### Finding a series quickly

Use the header search when you already know the title. Search is series-based,
so the result takes you to the series profile rather than directly to one
volume. From there, use the volume table to choose the exact release.

This is the recommended path when you want to understand a franchise:

```text
Search → Series page → Anime/impact information → Volume table → Volume page
```

### Starting from a weekly ranking

Use the home page when you want to follow what was selling recently:

```text
Latest → select a title → Volume page → select a week → Week page
```

This path is useful for checking a volume’s launch, identifying competing
releases, or seeing how long a title stayed visible in the rankings.

### Starting from a question

| Question | Best place to start |
|---|---|
| What sold the most recently? | Latest |
| How did a volume perform after release? | Volume page |
| What was the ranking on a specific date? | Week page |
| Which series had the strongest sales? | Rankings → Series |
| Did an anime coincide with a sales increase? | Series page or Rankings → Anime Impact |
| Which genres tend to produce strong sellers? | Stats |
| Which studio has successful adaptations? | Stats or Browse → Studios |
| Which series are similar? | Series page → Similar series |
| How do two releases compare? | Compare → Volumes |
| How do two franchises compare? | Compare → Series |

## How to read tables and controls

### Links and navigation controls

- Pink or accent-colored text is usually an interactive link.
- A title in a table opens the most specific related page.
- Disabled Previous/Next buttons mean there is no neighboring record.
- A Compare link may pre-fill one side of the comparison automatically.
- The browser Back button can be used safely; selections are reflected in the
  URL on comparison pages.

### Numbers and abbreviations

Large values may be shortened in cards:

- `k` means thousand.
- `M` means million.
- `B` means billion.

Tables generally show full numbers. A dash (`—`) means that the value is
missing or not applicable, not that it is definitely zero.

### Dates

Weekly rankings use a start date and end date. A week can cross a calendar
year, so the displayed week label should be read as a range rather than as a
single calendar date.

Anime cards use the available air date range. If an anime has no known ending
date, only the start date may be shown.

## Understanding sales metrics

### Weekly copies

Weekly copies are the copies recorded for a title in one ranking week. This is
the most useful metric for:

- Comparing releases at the same time.
- Finding launch-week peaks.
- Studying changes around an anime premiere.

### Total recorded copies

Total recorded copies add the available weekly records for a volume or series.
They are useful for measuring the observed chart run, but they are affected by
how long a title was tracked.

### Average sales per volume

Average sales per volume divides a series’ observed sales by its tracked volume
count. It is often more informative than raw series totals when comparing a
short series with a long-running series.

It still should not be treated as a perfect measure of popularity: volumes can
have different release dates, editions, and chart lifetimes.

### Peak rank and weeks tracked

- **Peak rank** is the best rank reached by a volume; rank `#1` is best.
- **Weeks tracked** is the number of ranking weeks for which the volume appears
  in the available data.

A high peak rank indicates a strong position at least once. A large number of
tracked weeks indicates durability, but does not by itself mean the title had
the largest total sales.

## Understanding anime impact

The site uses the earliest available anime adaptation as the main event for a
series. The impact summary compares a fixed period before and after that event.

### Immediate response

This is the first post-premiere window. It answers:

> Did sales change soon after the anime began?

### Why results should be treated as signals

Sales can be affected by many events at the same time:

- A new volume release.
- A major story event.
- A film or game release.
- A promotion or reprint.
- Seasonality.
- Changes in ranking coverage.

Use anime impact as a way to find interesting cases for investigation, not as a
causal experiment.

## Using the analytical pages together

The site is most useful when pages are combined rather than viewed in
isolation.

### From a leaderboard to an explanation

1. Open a leaderboard.
2. Select an unexpected series.
3. Read its SeriesPage metadata and MAL signal.
4. Open its adaptations section.
5. Inspect the sales chart around the premiere.
6. Open individual volumes to identify which release drove the change.

### From a genre to a title

1. Open Browse → Genres.
2. Select a genre.
3. Sort or page through the associated series.
4. Open a high-performing or unusual series.
5. Compare it with another series from the same genre.

### From a studio to a pattern

1. Open Browse → Studios.
2. Select a studio.
3. Review its connected adaptations.
4. Open the associated series.
5. Compare the studio’s successful genres with the broader Stats patterns.

### From Anime Impact to a specific title

1. Open Rankings → Anime Impact.
2. Select an interesting result from the anime-associated increase table.
3. Open its SeriesPage.
4. Compare the observed sales pattern with the adaptation information and chart.

## Common user scenarios

### “I want to know whether an anime helped a manga.”

Open the SeriesPage and look at the anime impact summary. Then inspect the
weekly chart around the gold premiere marker. If the result is interesting,
open Rankings → Anime Impact to compare it with other adaptations.

### “I want to compare two manga at the same stage.”

Use Compare → Volumes. Pick the two volumes and compare their weekly curves
from their release positions. This is more appropriate than comparing their
calendar dates when the releases happened in different years.

### “I want to compare two franchises fairly.”

Use Compare → Series. The chart uses yearly totals, which avoids forcing two
series with different publication histories onto the same release-week axis.
Review the MAL and adaptation context rows before drawing conclusions.

### “I want to find an underrated commercial success.”

Open Rankings → Audience vs Sales and use the commercial/critical gap view. Then verify the
result on the SeriesPage using average sales per volume, not only raw totals.
Remember that the lower-rated category is restricted to MAL scores below 7.5.

### “I want to find a genre with durable sellers.”

Open Stats and read the Genre success patterns section. Look at median weeks
charted and top-quarter success rate, not only median or total copies. Then
open Browse → Genres to inspect the individual series behind the pattern.

### “I want to investigate a studio’s strengths.”

Use Stats for the studio success rate and strongest genres, then use Browse →
Studios for the individual adaptation list. The studio page is better for
discovery; Stats is better for comparing the overall pattern.

## What each page does not answer

The website is designed to avoid overclaiming:

- The Home page does not explain why a title sold well.
- A Volume page does not represent every copy sold outside the observed ranking.
- A SeriesPage anime marker does not prove causation.
- A leaderboard does not replace reading the underlying series context.
- MAL is a global community signal, not a Japanese sales measure.
- Genre and demographic labels are metadata categories, not mutually exclusive
  classifications.

When a result looks surprising, follow the links from the ranking to the
SeriesPage and VolumePage instead of relying on one aggregate number.

## Troubleshooting the user interface

### The page shows an API error

Confirm that the API terminal is running and that it is listening on
`http://localhost:8000`. Refresh the page after starting it.

### The page keeps loading

Check the browser developer console and the API terminal. A stopped database
server can prevent every data request from completing.

### A table looks crowded

Use the table’s pagination controls. On narrow screens, swipe horizontally
inside wide tables. Use the page’s sort selector to bring the most relevant
rows into view.

### A series has no anime data

That means no matching adaptation was available in the filtered anime dataset,
or the match did not meet the matching threshold. The manga metadata and sales
sections can still be used normally.
