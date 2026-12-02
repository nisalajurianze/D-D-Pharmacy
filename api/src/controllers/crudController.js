import { getPagination, paginatedResponse } from "../utils/pagination.js";
import { buildTextSearch } from "../utils/search.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { cache } from "../config/cache.js";
import { withProductionTransaction } from "../utils/mongoTransaction.js";

// Fields that should NEVER be set directly through the generic CRUD controller
const GLOBAL_BLOCKED_FIELDS = [
  "__v", "_id", "password", "passwordChangedAt",
  "refreshTokenHash", "createdAt"
];

function sanitizeBody(body, Model, blockedFields = []) {
  const sanitized = {};
  const globalBlocked = new Set(GLOBAL_BLOCKED_FIELDS);
  const localBlocked = new Set(blockedFields);

  for (const key of Object.keys(body || {})) {
    const rootField = key.split(".")[0];
    if (globalBlocked.has(key) || globalBlocked.has(rootField) || localBlocked.has(key) || localBlocked.has(rootField)) continue;

    // Verify key matches a schema path or a prefix of a nested schema path
    const isSchemaPath = !!Model.schema.paths[key];
    const isNestedPrefix = Object.keys(Model.schema.paths).some((path) => path.startsWith(key + "."));

    if (isSchemaPath || isNestedPrefix) {
      sanitized[key] = body[key];
    }
  }
  return sanitized;
}

export function createCrudController(Model, options = {}) {
  const {
    searchFields = [],
    filterFields = [],
    defaultSort = "-createdAt",
    populate = [],
    publicFilter = {},
    blockedFields = [],
    select,
    afterCreate,
    beforeUpdate,
    afterUpdate,
    beforeRemove,
    createActorFields = [],
    updateActorFields = [],
    saveOnUpdate = false,
    transactionalMutations = false
  } = options;

  const applyPopulate = (query) => {
    for (const item of populate) query.populate(item);
    return query;
  };

  const indexes = Model.schema?.indexes() || [];
  const hasTextIndex = indexes.some((idx) => Object.values(idx[0] || {}).includes("text"));
  const resolvedPublicFilter = () => typeof publicFilter === "function" ? publicFilter() : publicFilter;

  return {
    list: asyncHandler(async (req, res) => {
      const { page, limit, skip } = getPagination(req.query);
      const filters = { ...resolvedPublicFilter() };

      for (const field of filterFields) {
        if (req.query[field] !== undefined && req.query[field] !== "") filters[field] = req.query[field];
      }

      Object.assign(filters, buildTextSearch(req.query.search, searchFields, hasTextIndex));

      const sort = safeSort(req.query.sort, defaultSort);
      const [docs, total] = await Promise.all([
        applyPopulate(applySelect(Model.find(filters)).sort(sort).skip(skip).limit(limit)),
        Model.countDocuments(filters)
      ]);

      res.json({ success: true, data: paginatedResponse({ docs, total, page, limit }) });
    }),

    getById: asyncHandler(async (req, res) => {
      const doc = await applyPopulate(applySelect(Model.findOne({ _id: req.params.id, ...resolvedPublicFilter() })));
      if (!doc) throw new ApiError(404, "Record not found");
      res.json({ success: true, data: doc });
    }),

    create: asyncHandler(async (req, res) => {
      const doc = await mutate(async () => {
        const sanitized = sanitizeBody(req.body, Model, blockedFields);
        const createdDoc = await Model.create(withActorFields(sanitized, createActorFields, req.user));
        try {
          if (afterCreate) await afterCreate(createdDoc, req);
        } catch (error) {
          await createdDoc.deleteOne().catch(() => {});
          throw error;
        }
        return createdDoc;
      });
      await Promise.all([
        cache.invalidatePattern("/products"),
        cache.invalidatePattern("/settings"),
        cache.invalidatePattern("/home"),
        cache.invalidatePattern("/dashboard"),
        cache.invalidatePattern("/analytics"),
        cache.invalidatePattern("/search")
      ]);
      await populateDocument(doc);
      res.status(201).json({ success: true, data: doc });
    }),

    update: asyncHandler(async (req, res) => {
      const doc = await mutate(async () => {
        const sanitized = sanitizeBody(req.body, Model, blockedFields);
        if (Object.keys(sanitized).length === 0) throw new ApiError(400, "No editable fields provided");
        const update = withActorFields(sanitized, updateActorFields, req.user);
        let previousDoc;
        let updatedDoc;
        if (saveOnUpdate) {
          updatedDoc = await Model.findById(req.params.id);
          if (updatedDoc) {
            previousDoc = updatedDoc.toObject();
            updatedDoc.set(update);
            if (beforeUpdate) await beforeUpdate(updatedDoc, req, previousDoc);
            await updatedDoc.save();
          }
        } else {
          updatedDoc = await Model.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
        }
        if (!updatedDoc) throw new ApiError(404, "Record not found");
        if (afterUpdate) await afterUpdate(updatedDoc, req, previousDoc);
        return updatedDoc;
      });
      await Promise.all([
        cache.invalidatePattern("/products"),
        cache.invalidatePattern("/settings"),
        cache.invalidatePattern("/home"),
        cache.invalidatePattern("/dashboard"),
        cache.invalidatePattern("/analytics"),
        cache.invalidatePattern("/search")
      ]);
      await populateDocument(doc);
      res.json({ success: true, data: doc });
    }),

    remove: asyncHandler(async (req, res) => {
      await mutate(async () => {
        const doc = await Model.findById(req.params.id);
        if (!doc) throw new ApiError(404, "Record not found");
        if (beforeRemove) await beforeRemove(doc, req);
        await doc.deleteOne();
      });
      await Promise.all([
        cache.invalidatePattern("/products"),
        cache.invalidatePattern("/settings"),
        cache.invalidatePattern("/home"),
        cache.invalidatePattern("/dashboard"),
        cache.invalidatePattern("/analytics"),
        cache.invalidatePattern("/search")
      ]);
      res.json({ success: true, data: { id: req.params.id } });
    })
  };

  function mutate(work) {
    return transactionalMutations ? withProductionTransaction(work) : work();
  }

  function applySelect(query) {
    return select ? query.select(select) : query;
  }

  async function populateDocument(doc) {
    for (const item of populate) await doc.populate(item);
  }
}

function withActorFields(body, fields, user) {
  const output = { ...body };
  for (const field of fields) output[field] = user?._id;
  return output;
}

function safeSort(value, fallback) {
  if (!value) return fallback;
  const fields = String(value).trim().split(/\s+/).slice(0, 4);
  return fields.length && fields.every((field) => /^-?[A-Za-z_][A-Za-z0-9_.]*$/.test(field))
    ? fields.join(" ")
    : fallback;
}
