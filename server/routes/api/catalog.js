const express = require('express');
const router = express.Router();
const { loadCatalog } = require('../../config/catalog');

//Fixed display order; the home page renders one rail per cuisine.
const CUISINES = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese'];

//The catalog only changes with a deploy, so one read per process is enough.
let statsCache = null;
const catalogStats = function() {
    if (!statsCache) {
        const catalog = loadCatalog();
        const counts = new Map(CUISINES.map(cuisine => [cuisine, 0]));
        for (const dish of catalog.dishes) {
            if (counts.has(dish.cuisine)) {
                counts.set(dish.cuisine, counts.get(dish.cuisine) + 1);
            }
        }
        statsCache = {
            dishes: catalog.dishes.length,
            ingredients: catalog.ingredients.length,
            cuisines: CUISINES.map(cuisine => ({ cuisine, count: counts.get(cuisine) }))
        };
    }
    return statsCache;
}

//Public and counts only: no user, job, audit or admin numbers belong here.
router.get('/stats', function(req, res){
    res.send({ 'isSuccess': true, 'data': catalogStats() });
});

module.exports = router;
