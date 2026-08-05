// src/database/base.repository.ts
import {
  Model,
  Document,
  UpdateQuery,
  PipelineStage,
  Types,
  mongo,
} from 'mongoose';

// In mongoose 9, FilterQuery was removed; use mongo.Filter<T> (re-exported from mongodb).
type FilterQuery<T> = mongo.Filter<T>;

export abstract class BaseRepository<T extends Document> {
  constructor(protected readonly model: Model<T>) {}

  findById(id: string) {
    return this.model.findById(id).exec();
  }

  findOne(filter: FilterQuery<T>) {
    return this.model.findOne(filter as any).exec();
  }

  findMany(filter: FilterQuery<T> = {} as FilterQuery<T>) {
    return this.model.find(filter as any).exec();
  }

  create(data: Partial<T>) {
    return this.model.create(data);
  }

  updateById(id: string, data: UpdateQuery<T>) {
    return this.model
      .findByIdAndUpdate(id, data, { new: true })
      .exec();
  }

  deleteById(id: string) {
    return this.model.findByIdAndDelete(id).exec();
  }

  // Cursor pagination — returns `limit` docs older than `cursor` (a createdAt ISO string)
  async paginate(
    filter: FilterQuery<T>,
    cursor: string | undefined,
    limit: number,
  ) {
    const query: FilterQuery<T> = cursor
      ? { ...filter, createdAt: { $lt: new Date(cursor) } }
      : filter;

    const docs = await this.model
      .find(query as any)
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .exec();

    const hasMore = docs.length > limit;
    const items = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore
      ? (items[items.length - 1] as unknown as { createdAt: Date }).createdAt.toISOString()
      : null;

    return { items, nextCursor, hasMore };
  }

  aggregate<R = unknown>(pipeline: PipelineStage[]): Promise<R[]> {
    return this.model.aggregate<R>(pipeline).exec();
  }

  // Wrap multiple operations in a Mongoose session (transaction)
  async withTransaction<R>(
    fn: (session: Awaited<ReturnType<Model<T>['db']['startSession']>>) => Promise<R>,
  ): Promise<R> {
    const session = await this.model.db.startSession();
    session.startTransaction();
    try {
      const result = await fn(session);
      await session.commitTransaction();
      return result;
    } catch (err) {
      await session.abortTransaction();
      throw err;
    } finally {
      session.endSession();
    }
  }

  toObjectId(id: string) {
    return new Types.ObjectId(id);
  }
}
