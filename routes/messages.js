let express = require("express");
let mongoose = require("mongoose");
let router = express.Router();
let messageController = require("../controllers/messages");
let userController = require("../controllers/users");
let { CheckLogin } = require("../utils/authHandler");
let { SendMessageValidator, validatedResult } = require("../utils/validator");

router.get("/", CheckLogin, async function (req, res, next) {
    try {
        let result = await messageController.GetLatestMessagesByUser(req.user._id);
        res.send(result);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

router.get("/:userId", CheckLogin, async function (req, res, next) {
    try {
        let userId = req.params.userId;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).send({ message: "userID khong hop le" });
        }

        let otherUser = await userController.GetUserById(userId);
        if (!otherUser) {
            return res.status(404).send({ message: "khong tim thay user" });
        }

        let result = await messageController.GetConversation(req.user._id, userId);
        res.send(result);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

router.post("/", CheckLogin, SendMessageValidator, validatedResult, async function (req, res, next) {
    try {
        let { to, messageContent } = req.body;
        let otherUser = await userController.GetUserById(to);

        if (!otherUser) {
            return res.status(404).send({ message: "khong tim thay user nhan" });
        }

        let result = await messageController.CreateMessage(
            req.user._id,
            to,
            {
                type: messageContent.type,
                text: messageContent.text
            }
        );

        res.status(201).send(result);
    } catch (err) {
        res.status(400).send({ message: err.message });
    }
});

module.exports = router;
