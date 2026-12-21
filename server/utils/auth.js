const jwt = require('jsonwebtoken');

const expiration = '14d';
const algorithm = 'HS256';
const recommendedSecretLength = 32;
const developmentSecret = 'clearance-dev-secret';

const loadSecret = () => {
    const configured = process.env.JWT_SECRET;
    const isProduction = process.env.NODE_ENV === 'production';

    if (configured) {
        if (isProduction && configured.length < recommendedSecretLength) {
            console.warn(`[auth] JWT_SECRET is shorter than ${recommendedSecretLength} characters; use a longer random value.`);
        }
        return configured;
    }
    if (isProduction) {
        throw new Error('JWT_SECRET must be set in production.');
    }
    console.warn('[auth] JWT_SECRET is not set; using an insecure development secret.');
    return developmentSecret;
};

const secret = loadSecret();

const verifyToken = (token) => {
    try {
        const { data } = jwt.verify(token, secret, { algorithms: [algorithm], maxAge: expiration });
        return data;
    } catch {
        return null;
    }
};

module.exports = {
    verifyToken,
    authMiddleware: function ({ req }) {
        let token = req.body.token || req.query.token || req.headers.authorization;

        if (req.headers.authorization) {
            token = token.split(' ').pop().trim();
        }

        if (!token) {
            return req;
        }

        const user = verifyToken(token);
        if (user) {
            req.user = user;
        } else {
            console.log('Invalid token');
        }

        return req;
    },
    signToken: function (loggedInUser) {
        const payload = loggedInUser;
        return jwt.sign({ data: payload }, secret, { algorithm, expiresIn: expiration });
    },
};
