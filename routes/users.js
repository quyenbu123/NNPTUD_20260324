var express = require("express");
var router = express.Router();
let path = require("path");
let fs = require("fs");
let crypto = require("crypto");
let exceljs = require("exceljs");
let userModel = require("../schemas/users");
let roleModel = require("../schemas/roles");
let { validatedResult, CreateAnUserValidator, ModifyAnUserValidator } = require('../utils/validator')
let userController = require('../controllers/users')
let { CheckLogin, checkRole } = require('../utils/authHandler')
let { uploadExcel } = require("../utils/uploadHandler");
let { sendImportedUserPasswordMail, validateMailConfig } = require("../utils/sendMail");

function getCellValue(cell) {
  if (!cell) {
    return "";
  }

  if (typeof cell.value === "object" && cell.value !== null) {
    if (cell.value.text) {
      return String(cell.value.text).trim();
    }
    if (cell.value.result !== undefined && cell.value.result !== null) {
      return String(cell.value.result).trim();
    }
    if (cell.value.richText) {
      return cell.value.richText.map((item) => item.text).join("").trim();
    }
  }

  return String(cell.value || "").trim();
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function generateRandomPassword(length = 16) {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
  let password = "";

  while (password.length < length) {
    const randomIndex = crypto.randomInt(0, alphabet.length);
    password += alphabet[randomIndex];
  }

  return password;
}


router.get("/", CheckLogin, checkRole("ADMIN","MODERATOR"), async function (req, res, next) {//ADMIN
  let users = await userController.GetAllUser()
  res.send(users);
});

router.get("/:id", async function (req, res, next) {
  let result = await userController.GetUserById(
    req.params.id
  )
  if (result) {
    res.send(result);
  } else {
    res.status(404).send({ message: "id not found" })
  }
});

router.post("/", CreateAnUserValidator, validatedResult, async function (req, res, next) {
  
  try {
    let user = await userController.CreateAnUser(
      req.body.username, req.body.password,
      req.body.email, req.body.role
    )
    res.send(user);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.post("/import", uploadExcel.single("file"), async function (req, res, next) {
  if (!req.file) {
    return res.status(404).send({ message: "file not found" });
  }

  const pathFile = path.join(__dirname, "../uploads", req.file.filename);

  try {
    validateMailConfig();

    const workbook = new exceljs.Workbook();
    await workbook.xlsx.readFile(pathFile);

    const worksheet = workbook.worksheets[0];
    if (!worksheet || worksheet.rowCount < 2) {
      return res.status(400).send({ message: "file excel khong co du lieu" });
    }

    const headerUsername = getCellValue(worksheet.getRow(1).getCell(1)).toLowerCase();
    const headerEmail = getCellValue(worksheet.getRow(1).getCell(2)).toLowerCase();
    if (headerUsername !== "username" || headerEmail !== "email") {
      return res.status(400).send({ message: "file excel phai co 2 cot: username, email" });
    }

    const userRole = await roleModel.findOne({
      isDeleted: false,
      name: { $regex: /^user$/i }
    });

    if (!userRole) {
      return res.status(404).send({ message: "khong tim thay role user" });
    }

    const existingUsers = await userModel.find(
      { isDeleted: false },
      { username: 1, email: 1 }
    );

    const usernamesInDb = new Set(existingUsers.map((item) => item.username));
    const emailsInDb = new Set(existingUsers.map((item) => item.email.toLowerCase()));
    const usernamesInFile = new Set();
    const emailsInFile = new Set();
    const result = [];

    for (let index = 2; index <= worksheet.rowCount; index++) {
      const row = worksheet.getRow(index);
      const username = getCellValue(row.getCell(1));
      const email = getCellValue(row.getCell(2)).toLowerCase();
      const errors = [];

      if (!username) {
        errors.push("username khong duoc de trong");
      }
      if (!email) {
        errors.push("email khong duoc de trong");
      } else if (!isValidEmail(email)) {
        errors.push("email sai dinh dang");
      }
      if (usernamesInDb.has(username) || usernamesInFile.has(username)) {
        errors.push("username bi trung");
      }
      if (emailsInDb.has(email) || emailsInFile.has(email)) {
        errors.push("email bi trung");
      }

      if (errors.length > 0) {
        result.push({
          row: index,
          success: false,
          username,
          email,
          errors
        });
        continue;
      }

      const password = generateRandomPassword(16);
      let createdUser = null;

      try {
        createdUser = await userController.CreateAnUser(
          username,
          password,
          email,
          userRole._id
        );

        await sendImportedUserPasswordMail(email, username, password);

        usernamesInDb.add(username);
        emailsInDb.add(email);
        usernamesInFile.add(username);
        emailsInFile.add(email);

        result.push({
          row: index,
          success: true,
          data: {
            id: createdUser._id,
            username: createdUser.username,
            email: createdUser.email,
            role: userRole.name,
            emailSent: true
          }
        });
      } catch (error) {
        if (createdUser?._id) {
          await userModel.findByIdAndDelete(createdUser._id);
        }

        result.push({
          row: index,
          success: false,
          username,
          email,
          errors: [error.message]
        });
      }
    }

    res.send(result);
  } catch (err) {
    res.status(400).send({ message: err.message });
  } finally {
    if (fs.existsSync(pathFile)) {
      fs.unlinkSync(pathFile);
    }
  }
});

router.put("/:id", ModifyAnUserValidator, validatedResult, async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate
      (id, req.body, { new: true });

    if (!updatedItem) return res.status(404).send({ message: "id not found" });

    let populated = await userModel
      .findById(updatedItem._id)
    res.send(populated);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

router.delete("/:id", async function (req, res, next) {
  try {
    let id = req.params.id;
    let updatedItem = await userModel.findByIdAndUpdate(
      id,
      { isDeleted: true },
      { new: true }
    );
    if (!updatedItem) {
      return res.status(404).send({ message: "id not found" });
    }
    res.send(updatedItem);
  } catch (err) {
    res.status(400).send({ message: err.message });
  }
});

module.exports = router;
