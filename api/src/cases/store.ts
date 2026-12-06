// Case store: DynamoDB when TABLE_NAME is set (Lambda), otherwise in memory (local dev, tests).
import { ConditionalCheckFailedException, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import type { Case } from "../shared/types.js";

export interface CaseStore {
  /** Writes a new case. Returns false if the ref already exists. */
  putNew(c: Case): Promise<boolean>;
  get(ref: string): Promise<Case | undefined>;
  /** Overwrites an existing case (agency updates). */
  put(c: Case): Promise<void>;
}

export function memoryStore(): CaseStore {
  const items = new Map<string, Case>();
  return {
    async putNew(c) {
      if (items.has(c.ref)) return false;
      items.set(c.ref, structuredClone(c));
      return true;
    },
    async get(ref) {
      const c = items.get(ref);
      return c && structuredClone(c);
    },
    async put(c) {
      items.set(c.ref, structuredClone(c));
    },
  };
}

export function dynamoStore(tableName: string): CaseStore {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
  return {
    async putNew(c) {
      try {
        await doc.send(new PutCommand({ TableName: tableName, Item: c, ConditionExpression: "attribute_not_exists(#r)", ExpressionAttributeNames: { "#r": "ref" } }));
        return true;
      } catch (err) {
        if (err instanceof ConditionalCheckFailedException) return false;
        throw err;
      }
    },
    async get(ref) {
      const out = await doc.send(new GetCommand({ TableName: tableName, Key: { ref } }));
      return out.Item as Case | undefined;
    },
    async put(c) {
      await doc.send(new PutCommand({ TableName: tableName, Item: c, ConditionExpression: "attribute_exists(#r)", ExpressionAttributeNames: { "#r": "ref" } }));
    },
  };
}

let store: CaseStore | undefined;
export const getStore = (): CaseStore =>
  (store ??= process.env.TABLE_NAME ? dynamoStore(process.env.TABLE_NAME) : memoryStore());
