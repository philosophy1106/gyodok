import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import type { Item, Store } from './core';

export function dynamoStore(TableName: string): Store {
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  return {
    async get(pk) {
      const res = await db.send(new GetCommand({ TableName, Key: { pk }, ConsistentRead: true }));
      return res.Item as Item | undefined;
    },
    async list() {
      // 5명이 쓰는 작은 표라 전체를 읽어도 충분하다.
      const items: Item[] = [];
      let ExclusiveStartKey: Record<string, unknown> | undefined;
      do {
        const page = await db.send(new ScanCommand({ TableName, ConsistentRead: true, ExclusiveStartKey }));
        items.push(...((page.Items ?? []) as Item[]));
        ExclusiveStartKey = page.LastEvaluatedKey;
      } while (ExclusiveStartKey);
      return items;
    },
    async put(item) {
      await db.send(new PutCommand({ TableName, Item: item }));
    },
    async delete(pk) {
      await db.send(new DeleteCommand({ TableName, Key: { pk } }));
    },
    async increment(pk, ttl) {
      const res = await db.send(
        new UpdateCommand({
          TableName,
          Key: { pk },
          UpdateExpression: 'ADD #c :one SET #t = :ttl',
          ExpressionAttributeNames: { '#c': 'count', '#t': 'ttl' },
          ExpressionAttributeValues: { ':one': 1, ':ttl': ttl },
          ReturnValues: 'UPDATED_NEW',
        }),
      );
      return res.Attributes!.count as number;
    },
  };
}
