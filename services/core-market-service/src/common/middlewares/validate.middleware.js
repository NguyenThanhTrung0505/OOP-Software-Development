const override = (req, key, value) =>
    Object.defineProperty(req, key, {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
    });

export const validate = (schema) => (req, res, next) => {
    try {
        const parsed = schema.parse({
            // parse này ở router riêng của mỗi đứa
            body: req.body,
            query: req.query,
            params: req.params,
            headers: req.headers,
        });
        if (parsed.body !== undefined) req.body = parsed.body;
        if (parsed.query !== undefined) override(req, "query", parsed.query);
        if (parsed.params !== undefined) override(req, "params", parsed.params);
        next();
    } catch (error) {
        next(error);
    }
};
