const express = require('express');
const router = express.Router();
const database = require('../../config/database/connection');
const fileAction = require('../../config/file/file_action');
const path = require('path');
const jwt = require('jsonwebtoken');
const appDebug = require('../../config/debug/app_debug');
const profileEnum = require('../../config/enum/profile_enum');
const { verifyToken } = require('./verifyToken');
const { requireEditor } = require('../../config/admin/require_editor');
const { recordAudit } = require('../../config/admin/audit');
const indexJob = require('../../config/ai/index_job');
const { hasCookedToday } = require('../../config/ai/events');
const { imageCredit } = require('../../config/catalog');

const AUDIT_DETAIL_MAX = 80;

const auditDetail = function(value) {
    const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return text.length > AUDIT_DETAIL_MAX ? text.slice(0, AUDIT_DETAIL_MAX) + '...' : text;
};

//A failed audit write must not undo a create that already succeeded.
const auditContent = function(req, action, targetType, targetId, detail) {
    const user = req.current_user || {};
    return recordAudit({
        actorId: user._id || null,
        actorName: user.username || user.email || '',
        action,
        targetType,
        targetId,
        result: 'ok',
        detail: auditDetail(detail),
        ip: req.ip || ''
    }).catch((err) => {
        appDebug.writeLine(appDebug.DebugType.Exception, "Audit write failed : " + err);
    });
};

//The comment row is gone by the time an audit row is read, so the excerpt is prefixed.
const excerptOf = function(value) {
    return 'comment: ' + String(value || '').replace(/\s+/g, ' ').trim();
};

// Convert callback-based file operations to Promise
const findFilePathsAndMoveAsync = (dishPostData, rootPath, tempFolder, dishFolder) => {
    return new Promise((resolve, reject) => {
        fileAction.findFilePathsAndMove(dishPostData, rootPath, tempFolder, dishFolder, (newData) => {
            resolve(newData);
        });
    });
};

// Rewritten with async/await
const setDishBestPost = async function(_dishId, _dishPostId) {
    appDebug.writeLine(appDebug.DebugType.Comment, "Set dish best post");
    
    try {
        //Only one post per dish can be the best post
        await database.collections.DishPost.updateMany(
            { dish_id: _dishId, is_best_post: true },
            { is_best_post: false }
        );
        // Run both updates in parallel with Promise.all
        await Promise.all([
            database.collections.Dish.findByIdAndUpdate(_dishId, { best_post_id: _dishPostId }),
            database.collections.DishPost.findByIdAndUpdate(_dishPostId, { is_best_post: true })
        ]);
        
        appDebug.writeLine(appDebug.DebugType.Comment, "Success set dish best post");
        return {
            "status": profileEnum.ProfileStatus_SetBestPost.Success
        };
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error: " + err);
        return {
            "status": profileEnum.ProfileStatus_SetBestPost.Exception,
            "detail": err
        };
    }
};

// Rewritten with async/await
const createDishPost = async function(_postData) {
    // First, we try to create a dish post
    // If this user already created a post for this dish
    // We edit the current post
    let dish_id = _postData.dish_id;
    let user_id = _postData.data.user_id;
    let dish_name = _postData.data.name;
    let dish_name_vi = _postData.data.name_vi || "";
    let ingredients = _postData.data.ingredients;
    let short_detail = _postData.data.short_detail;
    let short_detail_vi = _postData.data.short_detail_vi || "";
    let profile_image = _postData.data.profile_image;
    let images = Array.isArray(_postData.data.images) ? _postData.data.images : [];
    let display_blocks = _postData.data.display_blocks;
    let unique_id = dish_id + "_" + user_id;

    //The folder name is built from this id, so it must be a plain database id
    if (!/^[a-f0-9]{24}$/i.test(String(dish_id))) {
        return {
            'status': profileEnum.ProfileStatus_PostCreate.Exception,
            'detail': "Invalid dish id"
        };
    }

    let dishPostData = {
        'name': dish_name,
        'name_vi': dish_name_vi,
        'user_id': user_id,
        'dish_id': dish_id,
        'unique_id': unique_id,
        'date_time': new Date().toJSON(),
        'points': 0,
        'ingredients': ingredients,
        'short_detail': short_detail,
        'short_detail_vi': short_detail_vi,
        'profile_image': profile_image,
        'images': images,
        'servings': _postData.data.servings || null,
        'nutrition': _postData.data.nutrition || null,
        'ingredient_amounts': Array.isArray(_postData.data.ingredient_amounts) ? _postData.data.ingredient_amounts : [],
        'display_blocks': display_blocks
    };

    appDebug.writeLine(appDebug.DebugType.Comment, "Create dish post: " + dish_name);
    
    try {
        // Move files from temporary to dish folder
        let dishFolderPath = 'public/gallery/dishs/' + dish_id + "/" + user_id + "/";
        let temporaryFolderPath = 'public/gallery/temporary/';
        let newDishPostData = await findFilePathsAndMoveAsync(
            dishPostData, 
            path.join(__dirname, '../../'), 
            temporaryFolderPath, 
            dishFolderPath
        );

        newDishPostData.unique_id = unique_id;
        
        // Try to create a dish post
        try {
            const res = await database.collections.DishPost.create(newDishPostData);
            appDebug.writeLine(appDebug.DebugType.Comment, "Success create dish post");
            return {
                'status': profileEnum.ProfileStatus_PostCreate.CreatingSuccess,
                'detail': "Success create dish post",
                'dish_post_id': res._id
            };
        } catch (err) {
            // Try to update instead
            try {
                //Points are votes from users; editing a post must not reset them
                delete newDishPostData.points;
                const res = await database.collections.DishPost.findOneAndUpdate(
                    { unique_id: unique_id }, 
                    newDishPostData,
                    { returnDocument: 'after' }
                );
                appDebug.writeLine(appDebug.DebugType.Comment, "Success edit dish post");
                return {
                    'status': profileEnum.ProfileStatus_PostCreate.EditingSuccess,
                    'detail': "Success edit dish post",
                    'dish_post_id': res._id
                };
            } catch (updateErr) {
                appDebug.writeLine(appDebug.DebugType.Exception, updateErr);
                return {
                    'status': profileEnum.ProfileStatus_PostCreate.Exception,
                    'detail': updateErr
                };
            }
        }
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, err);
        return {
            'status': profileEnum.ProfileStatus_PostCreate.Exception,
            'detail': err
        };
    }
};

// Rewritten with async/await
const createDish = async function(_postData) {
    // First, we convert name to right format:
    // Only allow name contain letter
    // Begin letter is upcase and other is lower case
    // Then, try to create Dish with this name
    // If already exists, we return status existed
    console.log("Create dish with data: ", _postData);
    let dishName = (typeof _postData.name === 'string' ? _postData.name.trim() : '') ||
        (typeof _postData.name_vi === 'string' ? _postData.name_vi.trim() : '');
    let user_id = _postData.userid;
    let ingredients = _postData.ingredients;
    let short_detail = _postData.short_detail;
    let profile_image = _postData.profile_image;
    let display_blocks = _postData.display_blocks;
    
    appDebug.writeLine(appDebug.DebugType.Comment, "Create dish: " + dishName);
    
    if (!/^[\p{L} _]+$/u.test(dishName)) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Dish name only allow letter and space");
        return {
            "status": profileEnum.ProfileStatus_Create.NameFormatException,
            "detail": "Dish name only allow letter and space"
        };
    }
    
    let dishData = {
        'name': dishName,
        'name_vi': _postData.name_vi || "",
        'best_post_id': "",
        'is_need_update': false
    };

    try {
        // Create the dish
        const dish = await database.collections.Dish.create(dishData);
        appDebug.writeLine(appDebug.DebugType.Comment, "Success create dish");
        
        // Add dish post data
        const dishId = dish._id;
        const ingredientPostData = {
            'dish_id': dishId,
            'data': {
                'name': dishName,
                'name_vi': _postData.name_vi || "",
                'user_id': user_id,
                'ingredients': ingredients,
                'short_detail': short_detail,
                'short_detail_vi': _postData.short_detail_vi || "",
                'profile_image': profile_image,
                'images': Array.isArray(_postData.images) ? _postData.images : [],
                'servings': _postData.servings || null,
                'nutrition': _postData.nutrition || null,
                'ingredient_amounts': Array.isArray(_postData.ingredient_amounts) ? _postData.ingredient_amounts : [],
                'display_blocks': display_blocks
            }
        };
        
        // Create dish post
        const dishPostResult = await createDishPost(ingredientPostData);
        
        if (dishPostResult.status === profileEnum.ProfileStatus_PostCreate.CreatingSuccess) {
            // Set this dishPost as best post
            const dishPostId = dishPostResult.dish_post_id;
            const bestPostResult = await setDishBestPost(dishId, dishPostId);
            
            if (bestPostResult.status === profileEnum.ProfileStatus_SetBestPost.Success) {
                return {
                    "status": profileEnum.ProfileStatus_Create.Success,
                    "dish_id": dishId,
                    "detail": "Success create dish"
                };
            } else {
                return {
                    "status": profileEnum.ProfileStatus_Create.Exception,
                    "detail": bestPostResult.detail
                };
            }
        } else {
            appDebug.writeLine(appDebug.DebugType.Comment, dishPostResult.detail);
            return {
                "status": profileEnum.ProfileStatus_Create.Exception,
                "detail": dishPostResult.detail
            };
        }
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, err);
        return {
            "status": profileEnum.ProfileStatus_Create.NameUsed,
            "detail": err
        };
    }
};

// Rewritten with async/await
const getDishDetail = async function(_dishId) {
    try {
        const response = await database.collections.Dish.findById(_dishId, 'name best_post_id');
        return {
            'status': profileEnum.ProfileStatus_Detail.Success,
            'data': response
        };
    } catch (err) {
        return {
            'status': profileEnum.ProfileStatus_Detail.Exception,
            'detail': err
        };
    }
};

//A failed state read must not hide the post: the viewer fields stay null and the buttons keep
//their default labels. Guests get null, never false.
const getViewerDishState = async function(req, dishPost) {
    if (!dishPost) {
        return { 'viewer_voted': null, 'viewer_cooked': null };
    }
    const viewerId = getViewerId(req);
    if (viewerId == null) {
        return { 'viewer_voted': null, 'viewer_cooked': null };
    }
    try {
        const [vote, cooked] = await Promise.all([
            database.collections.Vote.findOne({ user_id: viewerId, dish_post_id: dishPost._id }),
            hasCookedToday(viewerId, dishPost.dish_id)
        ]);
        return { 'viewer_voted': !!vote, 'viewer_cooked': !!cooked };
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Viewer state read failed : " + err);
        return { 'viewer_voted': null, 'viewer_cooked': null };
    }
};

// Rewritten with async/await
const getDishPostDetail = async function(_dishPostId, req, countView) {
    try {
        const response = await database.collections.DishPost.findById(
            _dishPostId,
            "name name_vi dish_id user_id is_best_post date_time points ingredients short_detail short_detail_vi profile_image images servings nutrition ingredient_amounts display_blocks hidden"
        );

        // Update views count; a caller that only needs the post says count_view=0
        if (countView) {
            await database.collections.DishPost.updateOne(
                { _id: _dishPostId },
                { $inc: { views: 1 } }
            );
        }

        const data = response ? response.toObject() : null;
        if (data && data.user_id) {
            const author = await database.collections.User.findById(data.user_id, "username");
            data.username = author ? author.username : null;
        }
        if (data) {
            data.image_credit = imageCredit('dish', data.name, data.profile_image);
            data.is_hidden = data.hidden === true;
            Object.assign(data, await getViewerDishState(req, data));
        }

        return {
            'status': profileEnum.ProfileStatus_PostDetail.Success,
            'data': data
        };
    } catch (err) {
        return {
            'status': profileEnum.ProfileStatus_PostDetail.Exception,
            'detail': err
        };
    }
};

const getBestDishPost = async function() {
    try {
        // Find the best dish post based on the maximum points in the DishPost collection
        const dishPost = await database.collections.DishPost.findOne(
            { is_best_post: true, hidden: { $ne: true } },
            "name name_vi dish_id user_id is_best_post date_time points views comments ingredients short_detail short_detail_vi profile_image images servings nutrition ingredient_amounts display_blocks"
        ).sort({ points: -1 });

        if (!dishPost) {
            return {
                'status': profileEnum.ProfileStatus_PostDetail.Success,
                'data': null
            };
        }

        const [user, ingredients] = await Promise.all([
            database.collections.User.findById(dishPost.user_id, "username"),
            database.collections.Ingredient.find({ _id: { $in: dishPost.ingredients || [] } }, "name")
        ]);
        //find() does not keep the order of the input ids, so look the names up by id
        const ingredientNames = new Map(ingredients.map(ingredient => [ingredient._id.toString(), ingredient.name]));

        const responseData = dishPost.toObject();

        // Add username to the response
        responseData.username = user ? user.username : "Unknown User";
        // Add ingredient name to each ingredient in the dish post
        responseData.ingredients = (responseData.ingredients || []).map(ingredient => {
            return {
                'ingredient_id': ingredient,
                'name': ingredientNames.get(ingredient.toString()) || "Unknown Ingredient",
            };
        });

        return {
            'status': profileEnum.ProfileStatus_PostDetail.Success,
            'data': responseData
        };
    } catch (err) {
        console.log("Error when get best dish post: ", err);
        return {
            'status': profileEnum.ProfileStatus_PostDetail.Exception,
            'detail': err
        }
    }
}

const COMMENT_MAX_LENGTH = 1000;

//Comments are readable without a session; a valid cookie only marks the viewer's own rows
const getViewerId = function(req) {
    try {
        const token = req.cookies ? req.cookies.token : null;
        if (!token) {
            return null;
        }
        return jwt.verify(token, process.env.JWT_SECRET).id || null;
    } catch (err) {
        return null;
    }
};

const toCommentData = function(_comment, _username, _viewerId) {
    return {
        'id' : _comment._id,
        'body' : _comment.body,
        'user_id' : _comment.user_id,
        'username' : _username || "Unknown User",
        'date_time' : _comment.date_time,
        'is_mine' : _viewerId != null && _viewerId.toString() === String(_comment.user_id),
        //The author keeps their hidden row; everyone else never receives it
        'is_hidden' : _comment.hidden === true,
    };
};

const listComments = async function(_dishPostId, _viewerId) {
    //A signed-in viewer also gets their own hidden rows, which they see flagged
    const filter = _viewerId == null
        ? { dish_post_id: _dishPostId, hidden: { $ne: true } }
        : {
            dish_post_id: _dishPostId,
            $or: [{ hidden: { $ne: true } }, { user_id: _viewerId.toString() }]
        };
    const comments = await database.collections.Comment.find(filter)
        .sort({ date_time: -1 })
        .limit(50);
    const userIds = [...new Set(comments.map(comment => comment.user_id))];
    const users = await database.collections.User.find({ _id: { $in: userIds } }, 'username');
    const usernames = new Map(users.map(user => [user._id.toString(), user.username]));

    return comments.map(comment => toCommentData(comment, usernames.get(String(comment.user_id)), _viewerId));
};

// Route handlers with async/await
// Post request to create a dish with verification token
router.post('/create_dish', requireEditor, async function(req, res) {
    const result = await createDish(req.body);
    if (result.status === profileEnum.ProfileStatus_Create.Success) {
        const detail = (typeof req.body.name === 'string' ? req.body.name.trim() : '')
            || (typeof req.body.name_vi === 'string' ? req.body.name_vi.trim() : '');
        await auditContent(req, 'dish.create', 'dish', result.dish_id, detail);
        indexJob.scheduleIfEnabled('dish', result.dish_id, req.current_user);
    }
    res.status(200).send(result);
});

router.post('/create_dish_post', verifyToken, async function(req, res) {
    if (!req.body.data) {
        return res.status(400).send({ 'status': profileEnum.ProfileStatus_PostCreate.Exception, 'detail': "Missing post data" });
    }
    //Never trust the user id from the client
    req.body.data.user_id = req.body.userid;
    const result = await createDishPost(req.body);
    const created = result.status === profileEnum.ProfileStatus_PostCreate.CreatingSuccess
        || result.status === profileEnum.ProfileStatus_PostCreate.EditingSuccess;
    if (created && result.dish_post_id) {
        const action = result.status === profileEnum.ProfileStatus_PostCreate.EditingSuccess
            ? 'dish_post.edit' : 'dish_post.create';
        await auditContent(req, action, 'dish_post', result.dish_post_id, req.body.data.name || '');
        indexJob.scheduleIfEnabled('dish_post', result.dish_post_id, req.current_user);
        indexJob.scheduleIfEnabled('dish', req.body.dish_id, req.current_user);
    }
    res.status(200).send(result);
});

router.get('/get_dish/:dish_id', async function(req, res) {
    const result = await getDishDetail(req.params.dish_id);
    res.status(200).send(result);
});

router.get('/get_dish_post/:dish_post_id', async function(req, res) {
    //count_view=0 is for lookups that must not inflate the post's view count
    const result = await getDishPostDetail(req.params.dish_post_id, req, req.query.count_view !== '0');
    res.status(200).send(result);
});

router.get('/get_best_dish_post', async function(req, res) {
    const result = await getBestDishPost();
    res.status(200).send(result);
})

// Comments on a dish post
router.get('/mine', verifyToken, async function(req, res) {
    try {
        const posts = await database.collections.DishPost.find({ user_id: req.body.userid })
            .sort({ date_time: -1 })
            .limit(50);

        res.status(200).send({
            'status' : profileEnum.ProfileStatus_Detail.Success,
            'status_code': profileEnum.Status_Code_Website.Success,
            'data' : posts.map(post => ({
                'id' : post._id,
                'name' : post.name,
                'name_vi' : post.name_vi || null,
                'short_detail' : post.short_detail,
                'profile_image' : post.profile_image,
                'is_best_post' : !!post.is_best_post,
                'is_hidden' : post.hidden === true,
                'date_time' : post.date_time,
            }))
        });
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error listing own dish posts : " + err);
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_Detail.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});
router.get('/comments/:dish_post_id', async function(req, res) {
    try {
        const data = await listComments(req.params.dish_post_id, getViewerId(req));
        res.status(200).send({
            'status' : profileEnum.ProfileStatus_Detail.Success,
            'status_code': profileEnum.Status_Code_Website.Success,
            'data' : data
        });
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error listing comments : " + err);
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_Detail.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});

router.post('/comment/:dish_post_id', verifyToken, async function(req, res) {
    const body = typeof req.body.body === 'string' ? req.body.body.trim() : '';
    if (body.length === 0 || body.length > COMMENT_MAX_LENGTH) {
        return res.status(400).send({
            'status' : profileEnum.ProfileStatus_PostCreate.Exception,
            'status_code': profileEnum.Status_Code_Website.BadRequest,
            'detail' : "Comment must contain 1 to " + COMMENT_MAX_LENGTH + " characters"
        });
    }

    try {
        const dishPost = await database.collections.DishPost.findById(req.params.dish_post_id);
        if (!dishPost) {
            return res.status(404).send({
                'status' : profileEnum.ProfileStatus_PostCreate.Exception,
                'status_code': profileEnum.Status_Code_Website.NotFound,
                'detail' : "Dish post not found"
            });
        }
        const created = await database.collections.Comment.create({
            dish_post_id: req.params.dish_post_id,
            user_id: req.body.userid,
            body: body,
            date_time: new Date()
        });
        //Keep the visible comment counter on the dish post in step
        await database.collections.DishPost.updateOne(
            { _id: req.params.dish_post_id },
            { $inc: { comments: 1 } }
        );
        const user = await database.collections.User.findOne({ _id: req.body.userid }, 'username');
        indexJob.scheduleIfEnabled('dish_post', req.params.dish_post_id, req.current_user);
        //The parent dish passage embeds its best post comments, so refresh that row too
        indexJob.scheduleIfEnabled('dish', dishPost.dish_id, req.current_user);
        res.status(200).send({
            'status' : profileEnum.ProfileStatus_PostCreate.CreatingSuccess,
            'status_code': profileEnum.Status_Code_Website.Success,
            'data' : toCommentData(created, user && user.username, req.body.userid)
        });
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error creating comment : " + err);
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_PostCreate.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});

router.delete('/comment/:comment_id', verifyToken, async function(req, res) {
    try {
        const comment = await database.collections.Comment.findById(req.params.comment_id);
        if (!comment) {
            return res.status(404).send({
                'status' : profileEnum.ProfileStatus_PostDetail.Exception,
                'status_code': profileEnum.Status_Code_Website.NotFound,
                'detail' : "Comment not found"
            });
        }
        if (String(comment.user_id) !== String(req.body.userid)) {
            return res.status(403).send({
                'status' : profileEnum.ProfileStatus_PostDetail.Exception,
                'status_code': profileEnum.Status_Code_Website.Forbidden,
                'detail' : "Only the author can delete a comment"
            });
        }

        const removed = await database.collections.Comment.findByIdAndDelete(req.params.comment_id);
        if (!removed) {
            //Another request deleted it first: do not decrement twice
            return res.status(404).send({
                'status' : profileEnum.ProfileStatus_PostDetail.Exception,
                'status_code': profileEnum.Status_Code_Website.NotFound,
                'detail' : "Comment not found"
            });
        }
        //Keep the visible comment counter on the dish post in step, floored at zero
        await database.collections.DishPost.updateOne(
            { _id: comment.dish_post_id },
            [{ $set: { comments: { $max: [0, { $subtract: [{ $ifNull: ["$comments", 0] }, 1] }] } } }],
            { updatePipeline: true }
        );
        await auditContent(req, 'comment.delete', 'comment', removed._id, excerptOf(comment.body));
        indexJob.scheduleIfEnabled('dish_post', comment.dish_post_id, req.current_user);
        //Deleted comment text must also leave the parent dish passage
        const parentPost = await database.collections.DishPost.findById(comment.dish_post_id, 'dish_id');
        if (parentPost && parentPost.dish_id) {
            indexJob.scheduleIfEnabled('dish', parentPost.dish_id, req.current_user);
        }
        res.status(200).send({
            'status' : profileEnum.ProfileStatus_PostDetail.Success,
            'status_code': profileEnum.Status_Code_Website.Success,
            'data' : { 'deleted' : true }
        });
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error deleting comment : " + err);
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_PostDetail.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});

// One vote per user and dish post; calling again removes it
router.post('/vote/:dish_post_id', verifyToken, async function(req, res) {
    try {
        const dishPost = await database.collections.DishPost.findById(req.params.dish_post_id);
        if (!dishPost) {
            return res.status(404).send({
                'status' : profileEnum.ProfileStatus_PostDetail.Exception,
                'status_code': profileEnum.Status_Code_Website.NotFound,
                'detail' : "Dish post not found"
            });
        }

        const voteFilter = {
            user_id: req.body.userid,
            dish_post_id: req.params.dish_post_id
        };
        let voted;
        let updated;

        try {
            //Delete first: only the request that really removed a row may decrement
            const removed = await database.collections.Vote.findOneAndDelete(voteFilter);
            if (removed) {
                voted = false;
                //Floor at zero so a drifted counter can never go negative
                updated = await database.collections.DishPost.findByIdAndUpdate(
                    req.params.dish_post_id,
                    [{ $set: { points: { $max: [0, { $subtract: [{ $ifNull: ["$points", 0] }, 1] }] } } }],
                    { returnDocument: 'after', updatePipeline: true }
                );
            } else {
                await database.collections.Vote.create({
                    ...voteFilter,
                    date_time: new Date()
                });
                voted = true;
                updated = await database.collections.DishPost.findByIdAndUpdate(
                    req.params.dish_post_id,
                    { $inc: { points: 1 } },
                    { returnDocument: 'after' }
                );
            }
        } catch (err) {
            //A concurrent first vote hit the unique index: the vote exists, so report that state
            if (err && err.code === 11000) {
                const current = await database.collections.DishPost.findById(req.params.dish_post_id);
                return res.status(200).send({
                    'status' : profileEnum.ProfileStatus_PostDetail.Success,
                    'status_code': profileEnum.Status_Code_Website.Success,
                    'data' : { 'voted' : true, 'points' : current ? current.points : 0 }
                });
            }
            throw err;
        }

        res.status(200).send({
            'status' : profileEnum.ProfileStatus_PostDetail.Success,
            'status_code': profileEnum.Status_Code_Website.Success,
            'data' : {
                'voted' : voted,
                'points' : updated ? updated.points : 0
            }
        });
    } catch (err) {
        appDebug.writeLine(appDebug.DebugType.Exception, "Error voting : " + err);
        res.status(500).send({
            'status' : profileEnum.ProfileStatus_PostDetail.Exception,
            'status_code': profileEnum.Status_Code_Website.InternalServerError,
            'detail' : err.toString()
        });
    }
});

// export this router to use in our index.js
module.exports = router;
