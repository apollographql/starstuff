import { ApolloServer } from "@apollo/server";
import { expressMiddleware } from "@as-integrations/express5";
import { buildSubgraphSchema } from "@apollo/subgraph";
import { ApolloServerPluginDrainHttpServer } from "@apollo/server/plugin/drainHttpServer";
import { rateLimit } from "express-rate-limit";
import express from "express";
import http from "http";
import { json } from "body-parser";
import cors from "cors";
import { parse } from "graphql";

const rateLimitTreshold = process.env.LIMIT || 5000;

const typeDefs = parse(`#graphql
  extend schema
    @link(url: "https://specs.apollo.dev/federation/v2.3"
          import: ["@key" "@shareable" "@external"])

  type Query {
    me: User
    recommendedProducts: [Product]
  }

  type User @key(fields: "id") {
    id: ID!
    name: String
    username: String @shareable
  }

  extend type Product @key(fields: "upc") {
    upc: String! @external
  }
`);

const users = [
  {
    id: "1",
    name: "Ada Lovelace",
    birthDate: "1815-12-10",
    username: "@ada",
  },
  {
    id: "2",
    name: "Alan Turing",
    birthDate: "1912-06-23",
    username: "@complete",
  },
];

const resolvers = {
  Query: {
    me(parent, args, contextValue, info) {
      info.cacheControl.setCacheHint({maxAge: 60, scope: 'PRIVATE' });
      return users[0];
    },
    recommendedProducts(parent, args, contextValue, info) {
      info.cacheControl.setCacheHint({ maxAge: 10, scope: 'PRIVATE' });

      let products = [{ upc: "1"}, { upc: "2"}, { upc: "3"}, { upc: "4"}].sort(() => Math.random() - Math.random()).slice(0, 2);
      return products;
    }
  },
  User: {
    __resolveReference(object, _, info) {
      info.cacheControl.setCacheHint({ maxAge: 60 });
      return users.find((user) => user.id === object.id);
    },
  },
};

async function startApolloServer(typeDefs, resolvers) {
  // Required logic for integrating with Express
  const app = express();

  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: rateLimitTreshold,
  });

  const httpServer = http.createServer(app);

  const server = new ApolloServer({
    schema: buildSubgraphSchema([
      {
        typeDefs,
        resolvers,
      },
    ]),
    allowBatchedHttpRequests: true,
    plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
  });

  await server.start();
  app.use("/", cors(), json(), limiter, expressMiddleware(server));

  // Modified server startup
  const port = process.env.PORT || 4001;

  await new Promise((resolve) => httpServer.listen({ port }, resolve));
  console.log(`🚀 Accounts Server ready at http://localhost:${port}/`);
}

startApolloServer(typeDefs, resolvers);
