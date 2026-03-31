let messageModel = require("../schemas/messages");

module.exports = {
    CreateMessage: async function (from, to, messageContent) {
        let newItem = new messageModel({
            from: from,
            to: to,
            messageContent: messageContent
        });

        await newItem.save();

        return await messageModel
            .findById(newItem._id)
            .populate("from", "username email fullName avatarUrl")
            .populate("to", "username email fullName avatarUrl");
    },
    GetConversation: async function (currentUserId, otherUserId) {
        return await messageModel
            .find({
                $or: [
                    { from: currentUserId, to: otherUserId },
                    { from: otherUserId, to: currentUserId }
                ]
            })
            .sort({ createdAt: 1, _id: 1 })
            .populate("from", "username email fullName avatarUrl")
            .populate("to", "username email fullName avatarUrl");
    },
    GetLatestMessagesByUser: async function (currentUserId) {
        let messages = await messageModel
            .find({
                $or: [
                    { from: currentUserId },
                    { to: currentUserId }
                ]
            })
            .sort({ createdAt: -1, _id: -1 })
            .populate("from", "username email fullName avatarUrl isDeleted")
            .populate("to", "username email fullName avatarUrl isDeleted");

        let latestMap = new Map();

        for (let message of messages) {
            let isCurrentUserSender = String(message.from._id) === String(currentUserId);
            let otherUser = isCurrentUserSender ? message.to : message.from;

            if (!otherUser || otherUser.isDeleted) {
                continue;
            }

            let otherUserId = String(otherUser._id);

            if (!latestMap.has(otherUserId)) {
                latestMap.set(otherUserId, {
                    user: {
                        _id: otherUser._id,
                        username: otherUser.username,
                        email: otherUser.email,
                        fullName: otherUser.fullName,
                        avatarUrl: otherUser.avatarUrl
                    },
                    message: {
                        _id: message._id,
                        from: message.from._id,
                        to: message.to._id,
                        messageContent: message.messageContent,
                        createdAt: message.createdAt,
                        updatedAt: message.updatedAt
                    }
                });
            }
        }

        return Array.from(latestMap.values());
    }
}
