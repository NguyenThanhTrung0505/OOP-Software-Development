export const getUserHelper = () => {
    return (req, res, next) => {
        req.user = {
            id: req.headers["x-user-id"],
            role: req.headers["x-user-role"],
            requestId: req.headers["x-request-id"],
        };
        next();
    };
};
