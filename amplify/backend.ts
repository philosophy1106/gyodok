import { defineBackend } from '@aws-amplify/backend';
import { RemovalPolicy } from 'aws-cdk-lib';
import { type CfnStage, CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, Table } from 'aws-cdk-lib/aws-dynamodb';
import { api } from './functions/api/resource';

const backend = defineBackend({ api });

// 배포된 브랜치의 데이터는 스택을 지워도 남긴다. 개인 샌드박스는 함께 지운다.
const dataStack = backend.createStack('gyodok-data');
const isBranch = dataStack.node.tryGetContext('amplify-backend-type') === 'branch';
const table = new Table(dataStack, 'Table', {
  partitionKey: { name: 'pk', type: AttributeType.STRING },
  billingMode: BillingMode.PAY_PER_REQUEST,
  timeToLiveAttribute: 'ttl',
  removalPolicy: isBranch ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
});
table.grantReadWriteData(backend.api.resources.lambda);
backend.api.addEnvironment('TABLE_NAME', table.tableName);

const apiStack = backend.createStack('gyodok-http');
const httpApi = new HttpApi(apiStack, 'HttpApi', {
  corsPreflight: {
    allowOrigins: ['*'],
    allowMethods: [CorsHttpMethod.POST],
    allowHeaders: ['content-type', 'authorization'],
  },
});
httpApi.addRoutes({
  path: '/',
  methods: [HttpMethod.POST],
  integration: new HttpLambdaIntegration('Api', backend.api.resources.lambda),
});
// 공개된 주소라 과한 호출로 요금이 나오지 않게 제한한다.
(httpApi.defaultStage!.node.defaultChild as CfnStage).defaultRouteSettings = {
  throttlingRateLimit: 25,
  throttlingBurstLimit: 50,
};

backend.addOutput({ custom: { apiUrl: `${httpApi.apiEndpoint}/` } });
