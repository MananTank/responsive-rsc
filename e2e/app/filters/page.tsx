import {
  ResponsiveSearchParamsProvider,
  ResponsiveSuspense,
} from "../../../dist";
import { Filters } from "./Filters";
import { PendingLabel } from "./PendingLabel";

type PageProps = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

export default async function Page(props: PageProps) {
  const { from, tab, tag } = await props.searchParams;

  return (
    <ResponsiveSearchParamsProvider value={{ from, tab, tag }}>
      <Filters />
      <ResponsiveSuspense
        searchParamsUsed={["from"]}
        fallback={<p data-testid="from-skeleton">Loading</p>}
      >
        <Section name="from" value={from} />
      </ResponsiveSuspense>
      <ResponsiveSuspense
        searchParamsUsed={["tab", "tag"]}
        fallback={<p data-testid="tab-skeleton">Loading</p>}
      >
        <Section name="tab" value={[tab, tag].flat().join()} />
      </ResponsiveSuspense>
      <ResponsiveSuspense
        searchParamsUsed={["from"]}
        fallback={<p data-testid="kept-skeleton">Loading</p>}
        suspendOnTransition={false}
      >
        <Section name="kept" value={from} />
        <PendingLabel />
      </ResponsiveSuspense>
    </ResponsiveSearchParamsProvider>
  );
}

let renderCount = 0;

async function Section(props: { name: string; value?: string | string[] }) {
  await new Promise((resolve) => setTimeout(resolve, 300));
  renderCount++;
  return (
    <p data-testid={props.name} data-render={renderCount}>
      {props.value?.toString() || "none"}
    </p>
  );
}
