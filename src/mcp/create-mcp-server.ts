import {
  McpServer,
  ResourceTemplate,
} from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ensureSeeded } from "@/db/seed";
import {
  createReviewQueueItem,
  getBrandWorkspace,
  listBrands,
  saveVerificationRun,
} from "@/db/repository";
import {
  compileAgentSkill,
  compileCssTokens,
  compileTaskContext,
  compileW3cTokens,
  type TaskType,
} from "@/lib/context-compiler";
import { runHybridVerification } from "@/lib/verifier";
import type { ArtifactType } from "@/lib/types";

export function createDesignnerMcpServer(): McpServer {
  ensureSeeded();

  const server = new McpServer({
    name: "designner-brand-os",
    version: "0.1.0",
  });

  // -------------------------------------------------------------------------
  // Resources (Dynamic templates across all brands in SQLite)
  // -------------------------------------------------------------------------
  server.registerResource(
    "brand-manifest",
    new ResourceTemplate("brand://{slug}/manifest", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/manifest`,
            name: `${b.name} — Brand OS Manifest`,
            description: b.tagline,
            mimeType: "application/json",
          })),
        };
      },
    }),
    {
      title: "Brand OS Manifest",
      description: "Full structured brand tokens, point of view, guidance, and exemplars.",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      if (!ws) {
        return {
          contents: [
            {
              uri: uri.href,
              text: JSON.stringify({ error: `Brand '${slug}' not found.` }),
            },
          ],
        };
      }
      const ctx = compileTaskContext(ws, { taskType: "full", detailLevel: "full" });
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(ctx, null, 2),
          },
        ],
      };
    }
  );

  server.registerResource(
    "brand-tokens-css",
    new ResourceTemplate("brand://{slug}/tokens.css", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/tokens.css`,
            name: `${b.name} — CSS Design Tokens`,
            description: `CSS custom properties, font imports, and motion curves for ${b.name}`,
            mimeType: "text/css",
          })),
        };
      },
    }),
    {
      title: "Brand CSS Tokens",
      description: "Production CSS variables & motion curves.",
      mimeType: "text/css",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/css",
            text: ws
              ? compileCssTokens(ws)
              : `/* Brand '${slug}' not found */`,
          },
        ],
      };
    }
  );

  server.registerResource(
    "brand-tokens-json",
    new ResourceTemplate("brand://{slug}/tokens.json", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/tokens.json`,
            name: `${b.name} — W3C Design Tokens`,
            description: `W3C design token JSON for ${b.name}`,
            mimeType: "application/json",
          })),
        };
      },
    }),
    {
      title: "W3C Design Tokens JSON",
      description: "Machine-readable W3C design token format.",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: ws
              ? JSON.stringify(compileW3cTokens(ws), null, 2)
              : JSON.stringify({ error: `Brand '${slug}' not found.` }),
          },
        ],
      };
    }
  );

  server.registerResource(
    "brand-skill",
    new ResourceTemplate("brand://{slug}/skill", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/skill`,
            name: `${b.name} — Agent SKILL.md`,
            description: `Actionable agent skill instructions for ${b.name}`,
            mimeType: "text/markdown",
          })),
        };
      },
    }),
    {
      title: "Brand Agent SKILL.md",
      description: "Drop-in agent skill prompt with rules, banned clichés, and exemplars.",
      mimeType: "text/markdown",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: ws ? compileAgentSkill(ws) : `# Brand '${slug}' not found`,
          },
        ],
      };
    }
  );

  server.registerResource(
    "brand-components",
    new ResourceTemplate("brand://{slug}/components", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/components`,
            name: `${b.name} — Component & Code Connect Registry`,
            description: `Production component imports, props, Figma/Storybook links, a11y contracts, and deprecation warnings for ${b.name}`,
            mimeType: "application/json",
          })),
        };
      },
    }),
    {
      title: "Brand Component Registry",
      description: "Code Connect mappings, prop schemas, accessibility contracts, and deprecation notices.",
      mimeType: "application/json",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: ws
              ? JSON.stringify(
                  {
                    brand: ws.brand.slug,
                    components: ws.components,
                  },
                  null,
                  2
                )
              : JSON.stringify({ error: `Brand '${slug}' not found.` }),
          },
        ],
      };
    }
  );

  server.registerResource(
    "brand-changelog",
    new ResourceTemplate("brand://{slug}/changelog", {
      list: async () => {
        const brands = listBrands();
        return {
          resources: brands.map((b) => ({
            uri: `brand://${b.slug}/changelog`,
            name: `${b.name} — SemVer Release Changelog`,
            description: `Version history and breaking/deprecation changelog for ${b.name}`,
            mimeType: "text/markdown",
          })),
        };
      },
    }),
    {
      title: "Brand SemVer Changelog",
      description: "Published SemVer releases and token/component migration history.",
      mimeType: "text/markdown",
    },
    async (uri, vars) => {
      const slug = String(vars.slug || "");
      const ws = getBrandWorkspace(slug);
      if (!ws) {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "text/markdown",
              text: `# Brand '${slug}' not found`,
            },
          ],
        };
      }
      const md =
        ws.versions.length > 0
          ? `# ${ws.brand.name} — Changelog (Current: v${ws.currentVersion})\n\n${ws.versions.map((v) => v.changelogMd).join("\n\n---\n\n")}`
          : `# ${ws.brand.name} — Changelog\n\nNo formal SemVer releases published yet (current working baseline: v${ws.currentVersion}).`;
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/markdown",
            text: md,
          },
        ],
      };
    }
  );

  // -------------------------------------------------------------------------
  // Tools
  // -------------------------------------------------------------------------
  server.registerTool(
    "list_brands",
    {
      description:
        "List all brand & design system workspaces available in Designner.",
    },
    async () => {
      const brands = listBrands().map((b) => ({
        slug: b.slug,
        name: b.name,
        mode: b.mode,
        tagline: b.tagline,
        sourceUrl: b.sourceUrl,
      }));
      return {
        content: [{ type: "text", text: JSON.stringify(brands, null, 2) }],
      };
    }
  );

  server.registerTool(
    "get_brand_context",
    {
      description:
        "Fetch task-scoped brand context (colors, ratios, typography, motion physics, tone of voice, logos, and exemplary work) before creating any UI, page, image, or copy.",
      inputSchema: {
        brandSlug: z.string().describe("Brand slug, e.g. 'vespera' or 'kinetix-cloud'"),
        taskType: z
          .enum(["landing_page", "social_card", "email", "product_ui", "copy", "full"])
          .optional()
          .describe("Scope context specifically to the artifact being created"),
        contextSlug: z
          .string()
          .optional()
          .describe("Optional enterprise sub-brand or channel slug, e.g. 'kinetix-labs'"),
        detailLevel: z.enum(["compact", "full"]).optional(),
      },
    },
    async ({ brandSlug, taskType, contextSlug, detailLevel }) => {
      const ws = getBrandWorkspace(brandSlug);
      if (!ws) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brand '${brandSlug}' not found.` }],
        };
      }
      const context = compileTaskContext(ws, {
        taskType: (taskType as TaskType) ?? "full",
        contextSlug,
        detailLevel: detailLevel ?? "full",
      });
      return {
        content: [{ type: "text", text: JSON.stringify(context, null, 2) }],
      };
    }
  );

  server.registerTool(
    "get_component",
    {
      description:
        "Look up official UI components and patterns (Code Connect mappings) with exact production import paths, props schemas, Figma/Storybook links, accessibility contracts, usage Do/Don'ts, and deprecation warnings.",
      inputSchema: {
        brandSlug: z
          .string()
          .describe("Brand slug, e.g. 'vespera' or 'kinetix-cloud'"),
        componentSlug: z
          .string()
          .optional()
          .describe("Exact component slug, e.g. 'drafting-button' or 'telemetry-button'"),
        query: z
          .string()
          .optional()
          .describe("Optional search keyword across component name, description, or import path"),
        includeDeprecated: z
          .boolean()
          .optional()
          .describe("Include deprecated components with migration warnings (default true)"),
      },
    },
    async ({ brandSlug, componentSlug, query, includeDeprecated }) => {
      const ws = getBrandWorkspace(brandSlug);
      if (!ws) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brand '${brandSlug}' not found.` }],
        };
      }

      const showDeprecated = includeDeprecated ?? true;
      let matches = ws.components;

      if (componentSlug) {
        const needle = componentSlug.toLowerCase().trim();
        matches = matches.filter(
          (c) =>
            c.slug.toLowerCase() === needle || c.name.toLowerCase() === needle
        );
      } else {
        if (!showDeprecated) {
          matches = matches.filter((c) => c.status !== "deprecated");
        }
        if (query && query.trim()) {
          const q = query.toLowerCase().trim();
          matches = matches.filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.slug.toLowerCase().includes(q) ||
              c.description.toLowerCase().includes(q) ||
              c.importPath.toLowerCase().includes(q) ||
              c.category.toLowerCase().includes(q)
          );
        }
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                brandSlug: ws.brand.slug,
                count: matches.length,
                components: matches,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  server.registerTool(
    "search_brand_assets",
    {
      description:
        "Retrieve official SVG logos, marks, and imagery art direction assets with usage guidance and do-not rules.",
      inputSchema: {
        brandSlug: z.string(),
        query: z.string().optional().describe("Optional filter keyword, e.g. 'logo' or 'dark'"),
      },
    },
    async ({ brandSlug, query }) => {
      const ws = getBrandWorkspace(brandSlug);
      if (!ws) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brand '${brandSlug}' not found.` }],
        };
      }
      const q = (query || "").toLowerCase().trim();
      const assets = ws.assets.filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.kind.toLowerCase().includes(q) ||
          a.usageGuidance.toLowerCase().includes(q)
      );
      return {
        content: [{ type: "text", text: JSON.stringify(assets, null, 2) }],
      };
    }
  );

  server.registerTool(
    "verify_brand_output",
    {
      description:
        "Verify generated HTML, CSS, or copy against the company's living brand system. Returns deterministic rule checks (colors, contrast, typography, motion, banned words), subjective taste scores, and human escalation flags.",
      inputSchema: {
        brandSlug: z.string(),
        content: z.string().describe("Generated HTML, CSS, SVG, or copy text to verify"),
        artifactType: z
          .enum(["landing_page", "social_card", "email", "copy", "product_ui"])
          .optional(),
        contextSlug: z.string().optional(),
        prompt: z.string().optional(),
      },
    },
    async ({ brandSlug, content, artifactType, contextSlug, prompt }) => {
      const ws = getBrandWorkspace(brandSlug);
      if (!ws) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brand '${brandSlug}' not found.` }],
        };
      }
      const type = (artifactType as ArtifactType) || "landing_page";
      const report = await runHybridVerification(ws, {
        content,
        artifactType: type,
        contextSlug,
        prompt,
      });

      const ctx = contextSlug
        ? ws.contexts.find((c) => c.slug === contextSlug)
        : null;
      saveVerificationRun(ws.brand.id, {
        contextId: ctx?.id ?? null,
        artifactType: type,
        prompt: prompt || "MCP verify_brand_output",
        inputSummary: content.slice(0, 240),
        report,
      });

      return {
        content: [{ type: "text", text: JSON.stringify(report, null, 2) }],
      };
    }
  );

  server.registerTool(
    "propose_brand_extension",
    {
      description:
        "Propose a new brand token, rule adjustment, or pattern exception discovered while working in the wild. Lands in Designner's Human Review Queue rather than silently mutating canonical taste.",
      inputSchema: {
        brandSlug: z.string(),
        title: z.string().describe("Short title of proposed rule or extension"),
        category: z.enum([
          "color",
          "typography",
          "spacing_layout",
          "motion",
          "imagery",
          "voice",
          "logo",
        ]),
        summary: z.string().describe("Rationale for why this should become part of the brand"),
        key: z.string().optional().describe("Suggested token key, e.g. 'spacing-table-cell'"),
        value: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Structured value payload for the proposed token/rule"),
        strictness: z.enum(["locked", "guided", "flexible"]).optional(),
        submittedBy: z.string().optional(),
      },
    },
    async ({
      brandSlug,
      title,
      category,
      summary,
      key,
      value,
      strictness,
      submittedBy,
    }) => {
      const ws = getBrandWorkspace(brandSlug);
      if (!ws) {
        return {
          isError: true,
          content: [{ type: "text", text: `Brand '${brandSlug}' not found.` }],
        };
      }

      const item = createReviewQueueItem(ws.brand.id, {
        kind: "agent_proposal",
        title,
        category,
        summary,
        payload: {
          proposedRule: {
            category,
            key: key || title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
            name: title,
            value: value || { detail: summary },
            guidance: summary,
            antiPattern: "",
            strictness: strictness || "guided",
          },
        },
        confidence: 0.85,
        submittedBy: submittedBy || "external-mcp-agent",
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                queued: true,
                reviewItemId: item.id,
                status: item.status,
                message: `Proposal submitted to ${ws.brand.name}'s Human Review Queue.`,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}
