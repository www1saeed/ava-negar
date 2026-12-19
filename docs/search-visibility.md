# Search visibility baseline

## Site navigation file

`/llms.txt` identifies the official site and source repository, then points to all three language home pages, setup guides, and privacy policies. It uses the website's existing static asset directory. When a route changes, update the corresponding link in this file. The website advertises the file with a `describedby` link, as suggested by the [llms.txt proposal](https://llmstxt.org/).

Search visibility is measured independently. Google Search ignores `llms.txt` for ranking and visibility, including in AI Overviews and AI Mode. Those features rely on ordinary Search indexing and ranking. [Google Search guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide#mythbusting-generative-ai-search-what-you-dont-need-to-do)

## Generative search results

On 2026-12-19, before deployment of the navigation file, each prompt below was run once in a fresh signed-out [Brave Ask](https://search.brave.com/ask) conversation. A project mention means the answer identified Ava Negar from `www1saeed/ava-negar` or `ava.1irani.com`. Similar names from other repositories were excluded. The official address in the answer and any citation to an official source were recorded independently.

| Prompt                                                                                                                                                                            | Project mentioned | Official website in answer             | Official source cited                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------- |
| چه ابزار رایگان و متن‌بازی برای تبدیل گفتار فارسی به متن وجود دارد که بعد از دانلود مدل آفلاین کار کند و صدا را آپلود نکند؟ منابع رسمی را لینک کنید.                              | No                | No                                     | No                                                                                    |
| Welche kostenlose Open-Source-App wandelt persische Sprache in Text um, funktioniert nach dem Modelldownload offline und lädt kein Audio hoch? Bitte verlinke offizielle Quellen. | No                | No                                     | No                                                                                    |
| What free, open-source Persian speech-to-text app works offline after downloading a model and does not upload audio? Link to official sources.                                    | No                | No                                     | No                                                                                    |
| What is Ava Negar (آوا نگار), and where is its official Persian speech-to-text website? Link to an official source.                                                               | Yes               | Yes, `ava.1irani.com` appeared as text | Yes, [project issue #23](https://github.com/www1saeed/ava-negar/issues/23) was linked |

The generic English answer mentioned `behroozam/Avanegar`, a different project. Perplexity required sign-in before the answers were visible. Microsoft Copilot also showed a sign-in page. These services produced no observable sample.

Repeat the prompts in fresh conversations after deployment. Record the date, service and mode, project mention, official website, and cited official source. This four-query baseline describes the observed responses and does not establish how often Ava Negar appears across services or over time.

## Web index check

Public `site:` queries for the Persian, German, and English pages returned no results in the sampled web search. This observation does not establish indexing status. URL-level index status and search impressions require access to the site's Search Console property.
