import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { BellPlus, ChevronDown, Filter, LoaderCircle, MapPin, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { PageShell } from "@/components/PageShell";
import { LoadCard } from "@/components/LoadCard";
import { LoadDetails } from "@/components/LoadDetails";
import { EQUIPMENT } from "@/lib/load-utils";
import { trpc } from "@/providers/trpc";
import { useAuth } from "@/hooks/useAuth";

type Filters = {
  origin?: string;
  destination?: string;
  equipment?: (typeof EQUIPMENT)[number];
  market: "all" | "US" | "CA" | "cross-border";
  quickPayOnly: boolean;
  maxDeadhead: number;
  sort: "newest" | "rate" | "ratePerMile" | "deadhead";
};

const initialFilters: Filters = { market: "all", quickPayOnly: false, maxDeadhead: 250, sort: "newest" };

export default function Board() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();
  const [filters, setFilters] = useState<Filters>(() => {
    const equipmentParam = params.get("equipment");
    return {
      ...initialFilters,
      origin: params.get("origin") || undefined,
      destination: params.get("destination") || undefined,
      equipment: EQUIPMENT.find((item) => item === equipmentParam),
    };
  });
  const [draft, setDraft] = useState({ origin: filters.origin || "", destination: filters.destination || "" });
  const [selectedId, setSelectedId] = useState<number | null>(Number(params.get("load")) || null);
  const [mobileDetails, setMobileDetails] = useState(false);
  const [mobileFilters, setMobileFilters] = useState(false);
  const { data, isLoading, isError, refetch, isFetching } = trpc.loads.list.useQuery(filters, { placeholderData: (previous) => previous });
  const { data: directLoad } = trpc.loads.get.useQuery({ id: selectedId ?? 0 }, { enabled: selectedId !== null });
  const saveSearch = trpc.loads.saveSearch.useMutation({
    onSuccess: () => {
      utils.loads.myActivity.invalidate();
      toast.success("Search saved", { description: "Open it anytime from My activity." });
    },
    onError: (error) => toast.error(error.message),
  });

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMobileDetails(false); setMobileFilters(false); }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const selectedLoad = selectedId === null
    ? data?.[0] || null
    : directLoad ?? data?.find((load) => load.id === selectedId) ?? null;
  const update = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((current) => ({ ...current, [key]: value }));
  const submitRoute = (event?: React.FormEvent) => {
    event?.preventDefault();
    setFilters((current) => ({ ...current, origin: draft.origin.trim() || undefined, destination: draft.destination.trim() || undefined }));
    setMobileFilters(false);
  };
  const reset = () => {
    setFilters(initialFilters);
    setDraft({ origin: "", destination: "" });
    setSelectedId(null);
  };
  const selectLoad = (id: number) => { setSelectedId(id); setMobileDetails(true); };
  const handleSave = () => {
    if (!isAuthenticated) { navigate("/login"); return; }
    saveSearch.mutate({ name: `${filters.origin || "Any origin"} → ${filters.destination || "Anywhere"}`, origin: filters.origin, destination: filters.destination, equipment: filters.equipment });
  };

  const filterContent = (
    <>
      <div className="filter-title"><span>SEARCH FILTERS</span><button onClick={reset} className="reset-button"><RotateCcw size={13} />Reset</button></div>
      <form onSubmit={submitRoute}>
        <label className="field-label" htmlFor="board-origin">Origin</label>
        <div className="input-with-icon"><MapPin size={16} /><input id="board-origin" value={draft.origin} onChange={(e) => setDraft({ ...draft, origin: e.target.value })} placeholder="City, state or province" /></div>
        <label className="field-label" htmlFor="board-destination">Destination <span>Optional</span></label>
        <div className="input-with-icon"><MapPin size={16} /><input id="board-destination" value={draft.destination} onChange={(e) => setDraft({ ...draft, destination: e.target.value })} placeholder="Anywhere" /></div>
        <button type="submit" className="button button-primary w-full"><Search size={16} />Search routes</button>
      </form>
      <div className="filter-section">
        <label className="field-label" htmlFor="equipment">Equipment</label>
        <div className="select-wrap"><select id="equipment" value={filters.equipment || ""} onChange={(e) => update("equipment", (e.target.value || undefined) as Filters["equipment"])}><option value="">All equipment</option>{EQUIPMENT.map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={15} /></div>
      </div>
      <div className="filter-section">
        <span className="field-label">Market</span>
        <div className="market-grid">
          {([["all", "All lanes"], ["US", "United States"], ["CA", "Canada"], ["cross-border", "Cross-border"]] as const).map(([value, label]) => <button key={value} className={filters.market === value ? "active" : ""} onClick={() => update("market", value)}>{label}</button>)}
        </div>
      </div>
      <div className="filter-section">
        <div className="range-label"><label htmlFor="deadhead">Maximum deadhead</label><strong>{filters.maxDeadhead} mi</strong></div>
        <input id="deadhead" className="range-input" type="range" min="0" max="250" step="25" value={filters.maxDeadhead} onChange={(e) => update("maxDeadhead", Number(e.target.value))} />
        <div className="range-marks"><span>0 mi</span><span>250 mi</span></div>
      </div>
      <label className="toggle-row"><span><b>Quick Pay only</b><small>Faster-payment options</small></span><input type="checkbox" checked={filters.quickPayOnly} onChange={(e) => update("quickPayOnly", e.target.checked)} /><i /></label>
      <button className="save-search" onClick={handleSave} disabled={saveSearch.isPending}><BellPlus size={17} /><span><b>{saveSearch.isPending ? "Saving…" : "Save this search"}</b><small>Keep this lane in your workspace</small></span></button>
      <div className="filter-note"><span className="live-dot" />New postings appear automatically after refresh.</div>
    </>
  );

  return (
    <PageShell className="board-page">
      <main className="board-layout">
        <aside className="filters-panel">{filterContent}</aside>
        <section className="results-panel" aria-label="Available loads">
          <div className="results-heading">
            <div><span className="eyebrow">LOAD BOARD / NORTH AMERICA</span><h1>Find your next haul.</h1><p>Compare the whole opportunity—not just the rate.</p></div>
            <button className="button button-secondary mobile-filter-button" onClick={() => setMobileFilters(true)}><Filter size={17} />Filters</button>
          </div>
          <div className="results-toolbar">
            <div className="result-tabs">
              <button className={!filters.quickPayOnly && filters.market !== "cross-border" ? "active" : ""} onClick={() => setFilters((f) => ({ ...f, quickPayOnly: false, market: "all" }))}>All loads</button>
              <button className={filters.quickPayOnly ? "active" : ""} onClick={() => update("quickPayOnly", !filters.quickPayOnly)}>Quick Pay</button>
              <button className={filters.market === "cross-border" ? "active" : ""} onClick={() => update("market", filters.market === "cross-border" ? "all" : "cross-border")}>Cross-border</button>
            </div>
            <div className="sort-control"><SlidersHorizontal size={14} /><select aria-label="Sort loads" value={filters.sort} onChange={(e) => update("sort", e.target.value as Filters["sort"])}><option value="newest">Newest first</option><option value="rate">Highest total rate</option><option value="ratePerMile">Best rate per mile</option><option value="deadhead">Lowest deadhead</option></select></div>
          </div>
          <div className="result-count"><span><strong>{data?.length ?? "—"}</strong> matching loads</span>{isFetching && <LoaderCircle size={14} className="spin" />}<span>Demonstration listings</span></div>
          <div className="load-list">
            {isLoading && [1, 2, 3, 4].map((item) => <div className="load-skeleton" key={item}><span /><span /><span /></div>)}
            {isError && <div className="empty-state"><h2>We couldn’t reach the load board.</h2><p>Your filters are still here. Try the request again.</p><button className="button button-primary" onClick={() => refetch()}>Try again</button></div>}
            {!isLoading && !isError && data?.length === 0 && <div className="empty-state"><span className="empty-route">→</span><h2>No loads on this exact lane.</h2><p>Try a wider deadhead range, another trailer, or a nearby market.</p><button className="button button-primary" onClick={reset}>Clear all filters</button></div>}
            {data?.map((load) => <LoadCard key={load.id} load={load} selected={selectedLoad?.id === load.id} onSelect={() => selectLoad(load.id)} />)}
          </div>
        </section>
        <aside className="details-panel">
          {selectedLoad ? <LoadDetails load={selectedLoad} onBooked={() => setSelectedId(null)} /> : <div className="details-placeholder">Select a load to see the route.</div>}
        </aside>
      </main>
      {mobileFilters && <div className="modal-layer"><button className="modal-backdrop" onClick={() => setMobileFilters(false)} aria-label="Close filters" /><section className="filter-drawer" role="dialog" aria-modal="true" aria-label="Search filters"><div className="drawer-header"><h2>Filter loads</h2><button className="icon-button" onClick={() => setMobileFilters(false)} aria-label="Close filters"><X size={21} /></button></div>{filterContent}<button className="button button-primary drawer-apply" onClick={() => setMobileFilters(false)}>Show {data?.length ?? 0} loads</button></section></div>}
      {mobileDetails && selectedLoad && <div className="modal-layer mobile-details-layer"><button className="modal-backdrop" onClick={() => setMobileDetails(false)} aria-label="Close load details" /><section className="details-drawer" role="dialog" aria-modal="true" aria-label="Load details"><button className="icon-button drawer-x" onClick={() => setMobileDetails(false)} aria-label="Close load details"><X size={21} /></button><LoadDetails load={selectedLoad} onClose={() => setMobileDetails(false)} onBooked={() => setMobileDetails(false)} /></section></div>}
    </PageShell>
  );
}
