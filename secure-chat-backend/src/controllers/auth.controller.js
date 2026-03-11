const bcrypt = require("bcrypt");

const User = require("../models/user.model");

const { generateToken } = require("../services/jwt.service");

exports.register = async (req, res) => {

    try {

        const { username, email, mobile, password, publicKey } = req.body;

        // Bypass MongoDB for rapid demo purposes.
        // Generate a mock user
        const user = {
            _id: `user_${Date.now()}`,
            username,
            email,
            publicKey
        };

        const token = generateToken(user._id);

        res.json({ user, token });

    } catch (err) {

        res.status(500).json({ error: err.message });

    }

};
exports.login = async (req, res) => {

    const { email, mobile, password } = req.body;

    console.log("[Demo Mode] Mocking Login Response for", email || mobile);

    // Bypass MongoDB for rapid demo purposes.
    const user = {
        _id: `user_demo_${Date.now()}`,
        email: email || "demo@user.com",
    };

    const token = generateToken(user._id);

    res.json({ token, user });

};