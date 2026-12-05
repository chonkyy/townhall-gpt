#!/usr/bin/env node
import { App } from "aws-cdk-lib";
import { TownhallGptStack } from "../lib/stack.js";

const app = new App();
new TownhallGptStack(app, "TownhallGptStack", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "ap-southeast-5" },
});
