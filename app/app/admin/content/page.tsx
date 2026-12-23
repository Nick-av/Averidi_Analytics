"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import ArticleContent from "@/components/insights/ArticleContent";
import { BRAND } from "@/lib/brand";
import { insightPillars } from "@/lib/insight-taxonomy";
import { normalizeInsightSeoTitle } from "@/lib/insight-seo-title";
import { insightSources } from "@/lib/editorial-evidence";

type PublicationStatus = "draft" | "published" | "scheduled";
type ArticleSource = { title: string; publisher: string; url: string; note: string };
type ArticleRow = {
  id: string; slug: string; title: string; category: string; content: string;
  featuredImageUrl: string | null; featuredImageAlt: string | null; excerpt: string | null; relatedSlugs: string;
  sources: string | null; featured: boolean; seoTitle: string | null; metaDescription: string | null;
  noIndex: boolean; published: boolean; publishedAt: string | null; scheduledAt: string | null;
};
type LibraryImage = { name: string; url: string; size: number; updatedAt: string; deletable: boolean };

const categories = [...new Set(insightPillars.flatMap((pillar) => [...pillar.categories]))];
const emptySource: ArticleSource = { title: "", publisher: "", url: "", note: "" };

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function toLocalDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function getStatus(article: ArticleRow): PublicationStatus {
  if (article.published) return "published";
  return article.scheduledAt ? "scheduled" : "draft";
}

function statusLabel(article: ArticleRow) {
  if (article.published) return "Published";
  if (article.scheduledAt) return "Scheduled · " + new Date(article.scheduledAt).toLocaleString();
  return "Draft";
}

const blank = {
  slug: "", title: "", category: categories[0] || "Sales Analysis", content: "",
  featuredImageUrl: "", featuredImageAlt: "", excerpt: "", relatedSlugs: [] as string[], sources: [] as ArticleSource[],
  featured: false, seoTitle: "", metaDescription: "", noIndex: false,
  publicationStatus: "draft" as PublicationStatus, scheduledAt: "",
};

export default function ContentAdmin() {
  const [rows, setRows] = useState<ArticleRow[]>([]);
  const [images, setImages] = useState<LibraryImage[]>([]);
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | PublicationStatus>("all");
  const [minimumScheduleTime, setMinimumScheduleTime] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/content", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load articles.");
      setRows(data);
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load articles.");
    }
  }, []);

  const loadImages = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/content/images", { credentials: "include", cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load the image library.");
      setImages(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to load the image library.");
    }
  }, []);

  useEffect(() => {
    // Defer initial requests to a microtask so the effect does not synchronously
    // trigger state updates through the loading callbacks.
    void Promise.resolve().then(() => {
      void load();
      void loadImages();
    });
  }, [load, loadImages]);

  function edit(article: ArticleRow) {
    let relatedSlugs: string[] = [];
    let sources: ArticleSource[] = [];
    try {
      const parsed = JSON.parse(article.relatedSlugs || "[]");
      if (Array.isArray(parsed)) relatedSlugs = parsed.filter((slug): slug is string => typeof slug === "string");
    } catch {}
    try {
      const parsed = JSON.parse(article.sources || "[]");
      if (Array.isArray(parsed)) sources = parsed.filter((source): source is ArticleSource =>
        !!source && typeof source.title === "string" && typeof source.publisher === "string" &&
        typeof source.url === "string" && typeof source.note === "string");
    } catch {}
    if (article.sources === null) sources = [...(insightSources[article.slug] || [])];
    setEditingId(article.id);
    setSlugManuallyEdited(true);
    setForm({
      slug: article.slug, title: article.title, category: article.category, content: article.content,
      featuredImageUrl: article.featuredImageUrl || "", featuredImageAlt: article.featuredImageAlt || "", excerpt: article.excerpt || "",
      relatedSlugs, sources, featured: article.featured, seoTitle: article.seoTitle || "",
      metaDescription: article.metaDescription || "", noIndex: article.noIndex,
      publicationStatus: getStatus(article), scheduledAt: toLocalDateTime(article.scheduledAt),
    });
    setPreview(false);
    setError("");
    setNotice("");
  }

  function cancelEdit() {
    setEditingId(null);
    setSlugManuallyEdited(false);
    setForm(blank);
    setPreview(false);
    setError("");
    setNotice("");
  }

  async function save() {
    if (saving || uploading) return;
    const wasPublished = Boolean(editingId && rows.some((article) => article.id === editingId && article.published));
    if (wasPublished && form.publicationStatus !== "published" && !window.confirm("This article is currently public. Continue to unpublish it" + (form.publicationStatus === "scheduled" ? " and schedule it for later" : " and save it as a draft") + "?")) return;
    if (form.publicationStatus === "scheduled" && !form.scheduledAt) {
      setError("Choose the date and time when this article should be published.");
      return;
    }
    if (form.publicationStatus === "scheduled" && new Date(form.scheduledAt).getTime() <= Date.now()) {
      setError("The scheduled publication time must be in the future.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        ...form,
        published: form.publicationStatus === "published",
        scheduledAt: form.publicationStatus === "scheduled" ? new Date(form.scheduledAt).toISOString() : null,
      };
      const response = await fetch("/api/admin/content", {
        method: editingId ? "PUT" : "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(editingId ? { ...payload, id: editingId } : payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save article.");
      const action = form.publicationStatus === "published" ? "published" : form.publicationStatus === "scheduled" ? (wasPublished ? "unpublished and scheduled" : "scheduled") : (wasPublished ? "unpublished and saved as a draft" : "saved as a draft");
      cancelEdit();
      setNotice("Article " + action + " successfully.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save article.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteArticle(article: ArticleRow) {
    if (deletingId) return;
    if (!window.confirm('Delete "' + article.title + '" permanently? This cannot be undone.')) return;
    setDeletingId(article.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/content/" + encodeURIComponent(article.id), {
        method: "DELETE", credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete article.");
      if (editingId === article.id) cancelEdit();
      setNotice("Article deleted.");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete article.");
    } finally {
      setDeletingId(null);
    }
  }

  async function uploadImage(file?: File) {
    if (!file) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const data = new FormData();
      data.set("file", file);
      const response = await fetch("/api/admin/content/images", {
        method: "POST", credentials: "include", body: data,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to upload image.");
      setForm((current) => ({ ...current, featuredImageUrl: result.url }));
      await loadImages();
      setNotice("Image uploaded and selected.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to upload image.");
    } finally {
      setUploading(false);
    }
  }

  function insertInlineImage(image: LibraryImage) {
    const alt = (form.featuredImageAlt || form.title || "Article image").replace(/[\[\]]/g, "").trim();
    const markdown = "![" + alt + "](" + image.url + ")";
    setForm((current) => ({
      ...current,
      content: current.content.trim()
        ? current.content.trimEnd() + "\n\n" + markdown + "\n\n"
        : markdown + "\n\n",
    }));
    setNotice("Image Markdown added to the end of the article. You can edit its alt text and add a caption.");
    setError("");
  }

  async function deleteImage(image: LibraryImage) {
    if (!image.deletable) return;
    if (form.featuredImageUrl === image.url || form.content.includes(image.url)) {
      setError("This image is selected or used in the current article. Remove those references before deleting it.");
      return;
    }
    if (!window.confirm("Delete this image permanently?")) return;
    try {
      const response = await fetch("/api/admin/content/images?name=" + encodeURIComponent(image.name), {
        method: "DELETE", credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete image.");
      setNotice("Image deleted.");
      await loadImages();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to delete image.");
    }
  }

  function toggleRelated(slug: string) {
    setForm((current) => ({
      ...current,
      relatedSlugs: current.relatedSlugs.includes(slug)
        ? current.relatedSlugs.filter((item) => item !== slug)
        : [...current.relatedSlugs, slug],
    }));
  }

  function updateSource(index: number, field: keyof ArticleSource, value: string) {
    setForm((current) => ({
      ...current,
      sources: current.sources.map((source, sourceIndex) => sourceIndex === index ? { ...source, [field]: value } : source),
    }));
  }

  const visibleRows = rows.filter((article) => {
    const query = search.trim().toLowerCase();
    const matchesSearch = !query || [article.title, article.slug, article.category].some((value) => value.toLowerCase().includes(query));
    return matchesSearch && (statusFilter === "all" || getStatus(article) === statusFilter);
  });

  const searchTitle = normalizeInsightSeoTitle(form.seoTitle || form.title || "Article title") + " | Averidi";
  const searchDescription = form.metaDescription || form.excerpt || form.title || "Article description preview.";
  const canonicalPreview = BRAND.siteUrl + "/insights/" + (form.slug || "article-slug");
  const editingPublished = Boolean(editingId && rows.some((article) => article.id === editingId && article.published));

  return (
    <main className="shell">
      <div className="card">
        <h1>Insights &amp; Content</h1>
        <p className="muted">Create, edit, review, schedule, publish and manage articles and their search metadata.</p>
        <div className="admin-content-toolbar">
          <button className="button secondary" type="button" onClick={() => { void load(); void loadImages(); }}>Refresh articles and images</button>
          <span>{rows.length} articles · {rows.filter((article) => article.published).length} published · {rows.filter((article) => !article.published && article.scheduledAt).length} scheduled · {rows.filter((article) => !article.published && !article.scheduledAt).length} drafts</span>
        </div>

        <section className="admin-content-editor" aria-label="Article editor">
          <h2>{editingId ? "Edit article" : "Create article"}</h2>
          <div className="admin-form">
            <label>URL slug
              <input className="input" placeholder="Generated from article title; you can edit it" maxLength={120} value={form.slug} onChange={(event) => { setSlugManuallyEdited(true); setForm({ ...form, slug: event.target.value }); }} />
            </label>
            {editingId && <p className="muted">Changing this slug automatically creates a permanent redirect from the previous article URL.</p>}
            <label>Article title
              <input className="input" placeholder="Article title" maxLength={180} value={form.title} onChange={(event) => { const title = event.target.value; setForm((current) => ({ ...current, title, ...(!editingId && !slugManuallyEdited ? { slug: slugify(title) } : {}) })); }} />
            </label>
            <label>Category
              <select className="input" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                {!categories.includes(form.category) && <option value={form.category}>{form.category} (existing category)</option>}
                {categories.map((category) => <option value={category} key={category}>{category}</option>)}
              </select>
            </label>
            <label>Article excerpt
              <textarea className="textarea" rows={3} maxLength={500} placeholder="A concise summary shown below the article title and used as a description fallback." value={form.excerpt} onChange={(event) => setForm({ ...form, excerpt: event.target.value })} />
              <small>{form.excerpt.length}/500 characters</small>
            </label>

            <div className="admin-content-field">
              <label htmlFor="insight-featured-image">Featured image path</label>
              <input id="insight-featured-image" className="input" maxLength={2048} placeholder="/api/insights/images/..." value={form.featuredImageUrl} onChange={(event) => setForm({ ...form, featuredImageUrl: event.target.value })} />
              {form.featuredImageUrl && <div className="admin-content-image-preview"><Image src={form.featuredImageUrl} alt="Selected article featured image" width={240} height={126} unoptimized /></div>}
              <label>Featured image alt text
                <input className="input" maxLength={250} placeholder="Describe the image for accessibility and image search" value={form.featuredImageAlt} onChange={(event) => setForm({ ...form, featuredImageAlt: event.target.value })} />
                <small>{form.featuredImageAlt.length}/250 characters</small>
              </label>
              <label className="admin-content-upload">Upload image (JPEG, PNG, WebP or AVIF; maximum 5 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={uploading} onChange={(event) => { void uploadImage(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              </label>
              {uploading && <p className="muted">Uploading image…</p>}
              {images.length > 0 && <div className="admin-content-gallery"><strong>Image library</strong><div>{images.map((image) => <div className="admin-content-gallery-item" key={image.name}><button className={form.featuredImageUrl === image.url ? "selected" : ""} type="button" onClick={() => setForm({ ...form, featuredImageUrl: image.url })}><Image src={image.url} alt="" width={120} height={68} unoptimized /><span>{image.name}</span></button><button className="button secondary" type="button" onClick={() => insertInlineImage(image)}>Insert into article</button><button className="admin-content-image-delete" type="button" onClick={() => void deleteImage(image)} disabled={!image.deletable || form.featuredImageUrl === image.url || form.content.includes(image.url)}>{image.deletable ? "Delete" : "Site asset"}</button></div>)}</div></div>}
            </div>

            <label>Article content
              <textarea className="textarea admin-content-body" rows={22} maxLength={300000} placeholder={"Write the article using the supported Markdown format. Separate paragraphs with blank lines."} value={form.content} onChange={(event) => setForm({ ...form, content: event.target.value })} />
              <small>{form.content.length.toLocaleString()}/300,000 characters</small>
            </label>
            <div className="admin-content-format-help">
              <strong>Supported formatting</strong>
              <p><code>## Heading</code>, <code>### Subheading</code>, <code>![descriptive alt text](/image-path &quot;optional caption&quot;)</code>, <code>**bold**</code>, <code>*italic*</code>, <code>[link text](https://example.com)</code>, <code>`inline code`</code>, fenced code blocks, blockquotes, ordered and nested unordered lists, and Markdown tables.</p>
            </div>
            <div className="admin-content-preview-control">
              <button className="button secondary" type="button" onClick={() => setPreview((value) => !value)}>{preview ? "Hide preview" : "Preview article"}</button>
            </div>
            {preview && <section className="admin-content-preview"><p className="eyebrow">ARTICLE PREVIEW</p><h2>{form.title || "Article title"}</h2>{form.excerpt && <p className="admin-content-preview-excerpt">{form.excerpt}</p>}{form.featuredImageUrl && <Image src={form.featuredImageUrl} alt={form.featuredImageAlt || form.title || "Article image"} width={900} height={473} unoptimized />}<ArticleContent content={form.content} />{form.sources.length > 0 && <section><h3>Sources &amp; further reading</h3><ol>{form.sources.filter((source) => source.title && source.url).map((source, index) => <li key={index}><strong>{source.title}</strong> · {source.publisher}<p>{source.note}</p></li>)}</ol></section>}</section>}

            <section className="admin-content-sources">
              <div><strong>Sources and references</strong><p className="muted">Add primary or authoritative sources supporting factual claims. These appear in the article and in its Article structured data.</p></div>
              {form.sources.map((source, index) => <fieldset key={index}><legend>Source {index + 1}</legend><label>Source title<input className="input" maxLength={200} value={source.title} onChange={(event) => updateSource(index, "title", event.target.value)} /></label><label>Publisher<input className="input" maxLength={160} value={source.publisher} onChange={(event) => updateSource(index, "publisher", event.target.value)} /></label><label>Source URL<input className="input" type="url" maxLength={2048} placeholder="https://" value={source.url} onChange={(event) => updateSource(index, "url", event.target.value)} /></label><label>How this source supports the article<textarea className="textarea" rows={2} maxLength={1000} value={source.note} onChange={(event) => updateSource(index, "note", event.target.value)} /></label><button className="button secondary" type="button" onClick={() => setForm((current) => ({ ...current, sources: current.sources.filter((_, sourceIndex) => sourceIndex !== index) }))}>Remove source</button></fieldset>)}
              <button className="button secondary" type="button" onClick={() => setForm((current) => ({ ...current, sources: [...current.sources, { ...emptySource }] }))} disabled={form.sources.length >= 30}>Add source</button>
            </section>

            <div className="admin-content-related">
              <strong>Related articles</strong>
              <p className="muted">Select other articles to show as related content. Only published related articles appear publicly.</p>
              {rows.filter((article) => article.id !== editingId).length === 0 ? <p className="muted">Create another article before selecting related content.</p> : rows.filter((article) => article.id !== editingId).map((article) => <label key={article.id}><input type="checkbox" checked={form.relatedSlugs.includes(article.slug)} onChange={() => toggleRelated(article.slug)} /> <span>{article.title} <small>{statusLabel(article)}</small></span></label>)}
            </div>

            <label className="admin-content-check"><input type="checkbox" checked={form.featured} onChange={(event) => setForm({ ...form, featured: event.target.checked })} /> Feature this article in the Insights directory</label>
            <label>Publication status
              <select className="input" value={form.publicationStatus} onChange={(event) => setForm({ ...form, publicationStatus: event.target.value as PublicationStatus })}>
                <option value="draft">Draft — not publicly accessible</option>
                <option value="published">Publish now</option>
                <option value="scheduled">Schedule publication</option>
              </select>
            </label>
            {form.publicationStatus === "scheduled" && <label>Publication date and time<input className="input" type="datetime-local" value={form.scheduledAt} min={minimumScheduleTime} onFocus={() => setMinimumScheduleTime(toLocalDateTime(new Date(Date.now() + 60000).toISOString()))} onChange={(event) => setForm({ ...form, scheduledAt: event.target.value })} /><small>Uses the time zone of this browser. The server scheduler publishes the article when this time is reached.</small></label>}

            <section className="admin-content-seo">
              <h3>Search and AI discoverability</h3>
              <label>SEO title
                <input className="input" maxLength={180} placeholder="SEO title (optional)" value={form.seoTitle} onChange={(event) => setForm({ ...form, seoTitle: event.target.value })} />
                <small>{form.seoTitle.length}/180 characters · Averidi branding is appended automatically.</small>
              </label>
              <label>Meta description
                <textarea className="textarea" rows={3} maxLength={320} placeholder="Describe the article clearly for search results and AI summaries." value={form.metaDescription} onChange={(event) => setForm({ ...form, metaDescription: event.target.value })} />
                <small>{form.metaDescription.length}/320 characters</small>
              </label>
              <label className="admin-content-check"><input type="checkbox" checked={!form.noIndex} onChange={(event) => setForm({ ...form, noIndex: !event.target.checked })} /> Allow search engines to index this published article</label>
              <div className="admin-content-search-preview"><span>SEARCH RESULT PREVIEW</span><strong>{searchTitle}</strong><small>{canonicalPreview}</small><p>{searchDescription}</p></div>
              <div className="admin-content-social-preview"><span>SOCIAL SHARING PREVIEW</span><div><Image src={form.featuredImageUrl || BRAND.socialImagePath} alt={form.featuredImageAlt || form.title || "Averidi article preview"} width={1200} height={630} unoptimized /><section><small>AVERIDI.COM</small><strong>{searchTitle}</strong><p>{searchDescription}</p></section></div></div>
              <p className="muted">Canonical URL, Open Graph, Twitter metadata, Article JSON-LD, breadcrumbs and crawler visibility are generated by the site from these fields. Drafts and scheduled articles are not included in the public sitemap.</p>
            </section>

            <div className="admin-content-actions">
              <button className="button" type="button" onClick={() => void save()} disabled={saving || uploading}>{saving ? "Saving…" : form.publicationStatus === "published" ? "Save and publish" : form.publicationStatus === "scheduled" ? (editingPublished ? "Unpublish and schedule" : "Save publication schedule") : editingPublished ? "Unpublish article" : editingId ? "Save draft" : "Save article"}</button>
              {editingId && <button className="button secondary" type="button" onClick={cancelEdit} disabled={saving}>Cancel editing</button>}
            </div>
          </div>
        </section>

        {error && <div className="error" role="alert">{error}</div>}
        {notice && <p className="admin-content-notice" role="status">{notice}</p>}
        <section className="admin-content-list">
          <h2>Existing articles</h2>
          <div className="admin-content-filters"><input className="input" aria-label="Search articles" placeholder="Search title, slug or category" value={search} onChange={(event) => setSearch(event.target.value)} /><select className="input" aria-label="Filter publication status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | PublicationStatus)}><option value="all">All statuses</option><option value="draft">Drafts</option><option value="scheduled">Scheduled</option><option value="published">Published</option></select></div>
          {visibleRows.length === 0 ? <p className="muted">No articles match this search.</p> : visibleRows.map((article) => <div className="row admin-content-row" key={article.id}><span><b>{article.title}</b><small>{article.category} · /insights/{article.slug}</small><small>{statusLabel(article)}{article.noIndex ? " · Noindex" : ""}</small></span><span><button className="button secondary" type="button" onClick={() => edit(article)}>Edit</button><button className="button secondary" type="button" onClick={() => void deleteArticle(article)} disabled={deletingId === article.id}>{deletingId === article.id ? "Deleting…" : "Delete"}</button></span></div>)}
        </section>
      </div>
    </main>
  );
}
