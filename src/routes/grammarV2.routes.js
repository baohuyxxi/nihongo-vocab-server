import express from "express";
import { successResponse, errorResponse } from "../utils/response.js";
import { check, versionOf, publish, read } from "../services/grammarStore.js";
import { buildIndex, search, normalize } from "../services/grammarSearch.js";

export function createGrammarRouter(store = { versionOf, publish, read }) {
  const router = express.Router();
  let cache;
  async function load(version) {
    if (cache?.version === version) return cache.promise;
    const promise = store.read().then(async data => {
      check(await store.versionOf() === version, "Dataset changed, retry", 503);
      const index = buildIndex(data);
      return { ...data, index };
    });
    cache = { version, promise };
    try { return await promise; }
    catch (e) { if (cache?.promise === promise) cache = null; throw e; }
  }

  router.post("/admin/:action", async (req,res) => {
    check(process.env.ADMIN_API_KEY && req.get("x-admin-key") === process.env.ADMIN_API_KEY, "Forbidden", 403);
    const action = req.params.action;
    check(["validate","upsert"].includes(action), "Unknown action", 404);
    check(req.body && !Array.isArray(req.body), "JSON object required", 400);
    const version = req.get("x-dataset-version");
    check(action === "validate" || version, "Missing x-dataset-version", 428);
    const result = await store.publish(req.body, action === "validate", version);
    return successResponse(res, result);
  });

  const filters = ["jlpt","category","book","lesson","group"];
  const paging = ["page","limit"];
  function get(path, allowed, handler) {
    router.get(path, async (req,res) => {
      const q = req.query;
      for (const [key,v] of Object.entries(q)) {
        check(allowed.includes(key) && typeof v === "string" && v.trim() && v.length <= 250, "Invalid query parameter", 400);
      }
      check(!q.jlpt || /^N[1-5]$/.test(q.jlpt), "Invalid jlpt", 400);
      check(!q.mode || ["auto","exact","keyword","sentence"].includes(q.mode), "Invalid mode", 400);
      for (const field of paging) {
        if (q[field]) check(/^[1-9]\d{0,5}$/.test(q[field]) && (field !== "limit" || +q[field] <= 100), "Invalid pagination", 400);
      }
      const version = await store.versionOf();
      const etag = "W/\"grammar-2-" + version + "\"";
      if (path === "/index" || path === "/version") {
        res.set("ETag",etag).set("Cache-Control","public, max-age=0, must-revalidate");
        if (req.fresh) return res.status(304).end();
      }
      if (path === "/version") return successResponse(res, { version, schemaVersion: 2 });
      const data = await load(version);
      const result = handler(data, q, req.params);
      const meta = { version };
      if (allowed.includes("page")) {
        const page = Number(q.page || 1), limit = Number(q.limit || (path === "/suggest" ? 8 : 20));
        return successResponse(res,result.slice((page-1)*limit,page*limit),"Success",
          { ...meta, total: result.length, page, limit });
      }
      return successResponse(res,result,"Success",meta);
    });
  }
  const preview = d => d.index.map(x => x.preview);
  function filter(list,q) {
    const match = l => (!q.book || l.book === q.book) && (!q.lesson || l.node === q.lesson);
    return list.filter(x => (!q.group || x.groupKey === q.group) &&
      (!q.jlpt || x.jlpt === q.jlpt) && (!q.category || x.categories.includes(q.category)) &&
      (!(q.book || q.lesson) || x.locations.some(match)));
  }
  function byKey(list,key) {
    check(/^[a-z0-9][a-z0-9.-]{0,89}$/.test(key), "Invalid key", 400);
    const item = list.find(i => i.key === key);
    check(item,"Not found",404);
    return item;
  }
  get("/version",[]);
  get("/index",[],d => d.index.map(({ preview, terms }) => ({ ...preview, terms })));
  get("/stats",[],d => ({
    items: d.items.length, books: d.books.length, entries: d.entries.length,
    categories: [...new Set(d.items.flatMap(x => x.categories))].sort(),
    levels: Object.fromEntries(["N5","N4","N3","N2","N1"].map(l => [l,d.items.filter(x => x.jlpt === l).length]))
  }));
  get("/curricula",[],d => d.books.map(({key,title,nodes}) => ({key,title,total:nodes.length})));
  get("/curricula/:key",[],(d,q,p) => {
    const book = byKey(d.books,p.key);
    const positions = Object.groupBy(d.entries.filter(e => e.book === p.key), e => e.node);
    return { ...book, nodes: book.nodes.map(n => ({ ...n, count: positions[n.key]?.length || 0 })) };
  });
  get("/items",[...filters,...paging],(d,q) => {
    const rows = filter(preview(d),q);
    if (q.book && q.lesson) {
      const order = x => x.locations.find(l => l.book === q.book && l.node === q.lesson).order;
      rows.sort((a,b) => order(a)-order(b));
    }
    return rows;
  });
  get("/items/:key",[],(d,q,p) => {
    const item = byKey(d.items,p.key);
    const all = preview(d);
    const select = keys => all.filter(x => keys.includes(x.key));
    return { ...item, locations: byKey(all,p.key).locations, related: select(item.related),
      requires: select(item.requires), siblings: all.filter(x => x.key !== p.key && x.groupKey === item.groupKey),
      comparisons: d.comparisons.filter(c => c.members.includes(p.key)) };
  });
  get("/comparisons",[],d => d.comparisons);
  get("/comparisons/:key",[],(d,q,p) => {
    const c = byKey(d.comparisons,p.key);
    return { ...c, members: c.members.map(k => byKey(d.items,k)) };
  });
  for (const path of ["/search","/suggest"]) {
    get(path,["q","mode",...filters,...paging],(d,q) => {
      check(q.q && normalize(q.q), "Missing searchable text",400);
      const hits = filter(search(d.index,q.q,q.mode),q);
      return path === "/search" ? hits : hits.map(({key,pattern,meaning}) => ({key,pattern,meaning}));
    });
  }
  router.use((req,res) => errorResponse(res,"Not found",404));
  router.use((err,req,res,next) => {
    if (res.headersSent) return next(err);
    if (err.code === 11000) return errorResponse(res,"Duplicate key or position",409);
    if ([400,403,404,409,422,428,503].includes(err.status)) return errorResponse(res,err.message,err.status);
    return errorResponse(res);
  });
  return router;
}
export default createGrammarRouter();
