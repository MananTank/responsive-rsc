# responsive-rsc

## 0.1.0

### Minor Changes

- c71cb17: Fix wrong and outdated content:
  
  - Clearing a search param removes it from the URL and loads the right content.
  - Array search params replace the previous values instead of being added to them.
  - Browser back and forward update both the search params and the content.
  - `router.refresh()`, and Server Actions that refresh the page, show the new content and drop everything cached before.
  - Going back to the first visited search params no longer makes a request.
  - `ResponsiveSuspense` shows cached content right away, even when other search params on the page are new.
  - With `suspendOnTransition={false}`, the content that was on screen stays until the new content is ready.
  - Cached updates keep the `basePath` in the URL.
  
  Changes to be aware of:
  
  - Setting new search params now adds a browser history entry, as it already did for visited ones. Before, it replaced the current entry.
  - The minimum Next.js version is now 14.1.
