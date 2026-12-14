const { fmbDb } = require('../config/connection');
const { Schema } = require('mongoose');

const menuItemSchema = new Schema(
    {
        dish: {
            type: Schema.Types.ObjectId,
        },
        cook: {
            type: Schema.Types.ObjectId,
        },
        menuDate: {
            type: Date,
        },
        isPaid: {
            type: Boolean,
        },
        amount: {
            type: Number,
        },
    },
    {
        collection: 'menuitems',
    }
);

const MenuItem = fmbDb.model('MenuItem', menuItemSchema);

module.exports = MenuItem;
