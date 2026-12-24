import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "js-yaml";
import swaggerUi from "swagger-ui-express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const openapiPath = path.resolve(
    __dirname,
    "../../../../../contracts/openapi.yaml",
);

const baseSpec = load(fs.readFileSync(openapiPath, "utf8"));

const swaggerDocument = {
    ...baseSpec,
    servers: [
        {
            url: "/api/v1",
            description: "Gateway hiện tại (dùng khi Try it out)",
        },
        ...(baseSpec.servers ?? []),
    ],
};

export function setupSwagger(app) {
    app.get("/api-docs.json", (_req, res) => {
        res.json(swaggerDocument);
    });

    app.use(
        "/api-docs",
        swaggerUi.serve,
        swaggerUi.setup(swaggerDocument, {
            explorer: false,
            swaggerOptions: {
                persistAuthorization: true,
                validatorUrl: null,
            },
        }),
    );
}
