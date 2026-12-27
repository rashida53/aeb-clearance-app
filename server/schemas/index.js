const typeDefs = require('./typeDefs');
const baseResolvers = require('./resolvers');
const reimbursementResolvers = require('./reimbursementResolvers');

const resolvers = {
    ...baseResolvers,
    ...reimbursementResolvers,
    Query: { ...baseResolvers.Query, ...reimbursementResolvers.Query },
    Mutation: { ...baseResolvers.Mutation, ...reimbursementResolvers.Mutation },
};

module.exports = { typeDefs, resolvers };
