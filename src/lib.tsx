"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

// General types -------------------------------------

export type SearchParams = Record<string, string | string[] | undefined>;
export type SetSearchParams = React.Dispatch<
  React.SetStateAction<SearchParams>
>;

type Cache = {
  /** Provider value the server sent for each visited URL */
  pages: Map<string, SearchParams>;
  /** Rendered children of each ResponsiveSuspense, by section and search params */
  sections: Map<string, React.ReactNode>;
};

type RSCCache = {
  cache: Cache;
  params: SearchParams;
  /** Search params of the URL, ignoring a navigation in progress */
  settledParams: SearchParams;
  isNavigating: boolean;
  /** Whether the children passed by the server were rendered for the current URL */
  isContentCurrent: boolean;
  requestContent: () => void;
};

// contexts --------------------------------------------

const ResponsiveSearchParamsCtx = createContext<SearchParams | undefined>(
  undefined
);

const SetResponsiveSearchParamsCtx = createContext<SetSearchParams | undefined>(
  undefined
);

const RSCCacheCtx = createContext<RSCCache | undefined>(undefined);

const IsRSCPendingCtx = createContext<boolean | undefined>(undefined);

// Internals --------------------------------

// The URL each provider value was rendered for. The router can restore a page's
// content under a different URL, because pushState changes only the URL.
// Module level, so that it is still known after the provider remounts.
const contentUrls = new WeakMap<SearchParams, string>();

function createCache(): Cache {
  return { pages: new Map(), sections: new Map() };
}

function toValues(val: string | string[] | undefined) {
  return [val].flat().filter((v): v is string => !!v);
}

function updateSearchParams(current: string, params: SearchParams) {
  const urlSearchParams = new URLSearchParams(current);

  for (const key of Object.keys(params).sort()) {
    urlSearchParams.delete(key);
    for (const val of toValues(params[key])) {
      urlSearchParams.append(key, val);
    }
  }

  return urlSearchParams.toString();
}

/** Same key for the same search params, whatever their order in the URL */
function getPageKey(search: string) {
  const urlSearchParams = new URLSearchParams(search);
  urlSearchParams.sort();
  return urlSearchParams.toString();
}

function getSectionKey(id: string, used: string[], params: SearchParams) {
  return JSON.stringify([id, ...used.map((key) => toValues(params[key]))]);
}

function parseSearchParams(search: string) {
  const urlSearchParams = new URLSearchParams(search);
  const params: SearchParams = {};
  for (const key of urlSearchParams.keys()) {
    const values = urlSearchParams.getAll(key);
    params[key] = values.length > 1 ? values : values[0];
  }
  return params;
}

function CacheRSC(props: {
  children: React.ReactNode;
  sections: Cache["sections"];
  sectionKey: string;
  settledSectionKey: string;
  suspendOnTransition: boolean;
  isPending: boolean;
}) {
  const { sections, sectionKey, isPending } = props;

  if (isPending) {
    if (props.suspendOnTransition) {
      // never resolves - ResponsiveSuspense renders this again after the navigation
      throw new Promise<void>(() => {});
    }
    return sections.get(props.settledSectionKey) ?? props.children;
  }

  if (!sections.has(sectionKey)) {
    sections.set(sectionKey, props.children);
  }

  return sections.get(sectionKey);
}

// Components -----------------------------------------

export type ResponsiveSearchParamsProviderProps = {
  children: React.ReactNode;
  value: SearchParams;
};

export function ResponsiveSearchParamsProvider(
  props: ResponsiveSearchParamsProviderProps
) {
  const { value } = props;
  const pathname = usePathname();
  const router = useRouter();
  const pageKey = getPageKey(useSearchParams().toString());

  const [optimisticParams, setOptimisticParams] = useState<
    SearchParams | undefined
  >(undefined);
  const [currentCache, setCache] = useState(createCache);
  let cache = currentCache;

  if (!contentUrls.has(value)) {
    contentUrls.set(value, pageKey);
  }
  const isContentCurrent = contentUrls.get(value) === pageKey;
  const visitedValue = cache.pages.get(pageKey);

  // New content for a visited URL means that the page was refreshed, so
  // everything cached before that is outdated
  if (isContentCurrent && visitedValue && visitedValue !== value) {
    cache = createCache();
    setCache(cache);
  }

  useEffect(() => {
    if (isContentCurrent) {
      cache.pages.set(pageKey, value);
    }
  }, [cache, isContentCurrent, pageKey, value]);

  const settledParams = useMemo(() => {
    if (isContentCurrent) {
      return value;
    }
    return visitedValue ?? parseSearchParams(pageKey);
  }, [isContentCurrent, pageKey, value, visitedValue]);

  const params = optimisticParams ?? settledParams;

  const setResponsiveSearchParams: SetSearchParams = useCallback(
    (action) => {
      const newParams = {
        ...params,
        ...(typeof action === "function" ? action(params) : action),
      };
      const search = updateSearchParams(window.location.search, newParams);
      const query = search ? `?${search}` : "";
      const newPageKey = getPageKey(search);
      const visitedParams = cache.pages.get(newPageKey);

      setOptimisticParams(visitedParams ?? newParams);

      startTransition(() => {
        if (!visitedParams) {
          router.push(`${pathname}${query}`, { scroll: false });
        } else if (newPageKey === getPageKey(window.location.search)) {
          // cancels the navigation in progress, if any
          window.history.replaceState(null, "", window.location.href);
        } else {
          // update URL without a request to the server
          window.history.pushState(
            null,
            "",
            `${window.location.pathname}${query}`
          );
        }
        // applied together with the new URL
        setOptimisticParams(undefined);
      });
    },
    [cache, params, pathname, router]
  );

  const requestedPageKeyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (isContentCurrent) {
      requestedPageKeyRef.current = undefined;
    }
  }, [isContentCurrent]);

  const requestContent = useCallback(() => {
    if (requestedPageKeyRef.current !== pageKey) {
      requestedPageKeyRef.current = pageKey;
      router.refresh();
    }
  }, [pageKey, router]);

  const isNavigating = !!optimisticParams;
  const rscCache = useMemo(
    () => ({
      cache,
      params,
      settledParams,
      isNavigating,
      isContentCurrent,
      requestContent,
    }),
    [
      cache,
      params,
      settledParams,
      isNavigating,
      isContentCurrent,
      requestContent,
    ]
  );

  return (
    <ResponsiveSearchParamsCtx.Provider value={params}>
      <SetResponsiveSearchParamsCtx.Provider value={setResponsiveSearchParams}>
        <RSCCacheCtx.Provider value={rscCache}>
          {props.children}
        </RSCCacheCtx.Provider>
      </SetResponsiveSearchParamsCtx.Provider>
    </ResponsiveSearchParamsCtx.Provider>
  );
}

export type ResponsiveSuspenseProps = {
  searchParamsUsed: string[];
  children: React.ReactNode;
  fallback: React.ReactNode;
  suspendOnTransition?: boolean;
};

export function ResponsiveSuspense(props: ResponsiveSuspenseProps) {
  const { searchParamsUsed, suspendOnTransition = true } = props;
  const rscCache = useContext(RSCCacheCtx);
  if (rscCache === undefined) {
    throw new Error(
      "ResponsiveSuspense must be used within a <ResponsiveSearchParamsProvider>"
    );
  }

  const { cache, isNavigating, isContentCurrent, requestContent } = rscCache;
  const id = useId();
  const sectionKey = getSectionKey(id, searchParamsUsed, rscCache.params);
  const isCached = cache.sections.has(sectionKey);
  const isPending = isNavigating && !isCached;
  const isMissing = !isNavigating && !isContentCurrent && !isCached;

  useEffect(() => {
    if (isMissing) {
      requestContent();
    }
  }, [isMissing, requestContent]);

  return (
    <Suspense fallback={props.fallback}>
      <IsRSCPendingCtx.Provider value={isPending || isMissing}>
        {isMissing ? (
          props.fallback
        ) : (
          <CacheRSC
            isPending={isPending}
            suspendOnTransition={suspendOnTransition}
            sections={cache.sections}
            sectionKey={sectionKey}
            settledSectionKey={getSectionKey(
              id,
              searchParamsUsed,
              rscCache.settledParams
            )}
          >
            {props.children}
          </CacheRSC>
        )}
      </IsRSCPendingCtx.Provider>
    </Suspense>
  );
}

// Hooks ----------------------------------------------

export function isRSCPending() {
  const val = useContext(IsRSCPendingCtx);
  if (val === undefined) {
    throw new Error("isRSCPending must be used within a <ResponsiveSuspense>");
  }

  return val;
}

export function useResponsiveSearchParams() {
  const val = useContext(ResponsiveSearchParamsCtx);
  if (val === undefined) {
    throw new Error(
      "useResponsiveSearchParams must be used within a <ResponsiveSearchParamsProvider>"
    );
  }

  return val;
}

export function useSetResponsiveSearchParams() {
  const val = useContext(SetResponsiveSearchParamsCtx);
  if (val === undefined) {
    throw new Error(
      "useSetResponsiveSearchParams must be used within a <ResponsiveSearchParamsProvider>"
    );
  }
  return val;
}
