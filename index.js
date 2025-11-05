require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  SlashCommandBuilder,
  REST,
  Routes,
  Events,
  EmbedBuilder
} = require("discord.js");

const express = require("express"); // 🌐 Express eklendi
const app = express();
const port = 3000;

app.get("/", (req, res) => {
  res.sendStatus(200);
});

app.listen(port, () => {
  console.log(`🌐 Web sunucusu ${port} numaralı bağlantı noktasında yürütülüyor.`);
});

// ----------------------------------------------------------------

const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const ABONE_KANAL_ID = process.env.ABONE_KANAL_ID;
const ABONE_ROL_ID = process.env.ABONE_ROL_ID;
const MESAI_BILDIRIM_KANAL = "1435653783333109810";
const ABONE_LOG_KANAL = "1435186145024540723";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

let mesaideYetkililer = new Set();

// ---- Slash Komutu Kaydı ----
const commands = [
  new SlashCommandBuilder()
    .setName("mesai")
    .setDescription("Mesai sistemini kanala gönderir.")
].map(cmd => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(TOKEN);

(async () => {
  try {
    console.log("📦 Slash komutları yükleniyor...");
    await rest.put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), { body: commands });
    console.log("✅ /mesai komutu yüklendi.");
  } catch (err) {
    console.error(err);
  }
})();

// ---- Bot açılış ----
client.once("ready", async () => {
  console.log(`✅ ${client.user.tag} aktif!`);
  await client.user.setPresence({
    status: "dnd",
    activities: [{ name: "Elite Cheats #TR3", type: 0 }]
  });
});

// ---- Slash Komutu ----
client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === "mesai") {
    const startBtn = new ButtonBuilder()
      .setCustomId("mesai_basla")
      .setLabel("📗 Mesaiye Başla")
      .setStyle(ButtonStyle.Success);

    const stopBtn = new ButtonBuilder()
      .setCustomId("mesai_bitir")
      .setLabel("📕 Mesaiyi Bitir")
      .setStyle(ButtonStyle.Danger);

    const row = new ActionRowBuilder().addComponents(startBtn, stopBtn);

    const embed = new EmbedBuilder()
      .setTitle("Mesai Sistemi")
      .setColor("Green");

    // Kanal mesajı (herkes görür)
    await interaction.channel.send({ embeds: [embed], components: [row] });

    // Slash komut cevabı (gizli)
    await interaction.reply({ content: "✅ Mesai sistemi paneli oluşturuldu!", ephemeral: true });
  }
});

// ---- Buton İşlemleri ----
client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isButton()) return;

  const mesaiKanal = interaction.guild.channels.cache.get(MESAI_BILDIRIM_KANAL);

  if (interaction.customId === "mesai_basla") {
    if (mesaideYetkililer.has(interaction.user.id))
      return interaction.reply({ content: "Zaten mesaidesin!", ephemeral: true });

    mesaideYetkililer.add(interaction.user.id);
    mesaiKanal?.send(`✅ <@${interaction.user.id}> mesaiye başladı.`);
    await interaction.reply({ content: "Mesaiye başladın ✅", ephemeral: true });
  }

  if (interaction.customId === "mesai_bitir") {
    if (!mesaideYetkililer.has(interaction.user.id))
      return interaction.reply({ content: "Zaten mesaide değilsin!", ephemeral: true });

    mesaideYetkililer.delete(interaction.user.id);
    mesaiKanal?.send(`⏹️ <@${interaction.user.id}> mesaiyi bitirdi.`);
    await interaction.reply({ content: "Mesaiyi bitirdin ⏹️", ephemeral: true });
  }

  // ---- Abone Kabul / Reddet ----
  if (interaction.customId.startsWith("abone_kabul_")) {
    const memberId = interaction.customId.split("_")[2];
    const member = interaction.guild.members.cache.get(memberId);
    if (!member) return interaction.reply({ content: "Kullanıcı bulunamadı.", ephemeral: true });

    await member.roles.add(ABONE_ROL_ID);
    await interaction.reply({
      content: `✅ <@${member.id}> abone rolü verildi.\nVeren yetkili: <@${interaction.user.id}>`
    });

    const aboneLog = interaction.guild.channels.cache.get(ABONE_LOG_KANAL);
    aboneLog?.send(
      `📸 <@${member.id}> abone SS gönderdi ve rol **verildi** ✅\nVeren yetkili: <@${interaction.user.id}>`
    );
  }

  if (interaction.customId.startsWith("abone_reddet_")) {
    const memberId = interaction.customId.split("_")[2];
    const member = interaction.guild.members.cache.get(memberId);
    if (!member) return interaction.reply({ content: "Kullanıcı bulunamadı.", ephemeral: true });

    await interaction.reply({
      content: `❌ <@${member.id}> abone isteği reddedildi.\nReddeden yetkili: <@${interaction.user.id}>`
    });

    const aboneLog = interaction.guild.channels.cache.get(ABONE_LOG_KANAL);
    aboneLog?.send(
      `📸 <@${member.id}> abone SS gönderdi ama **rol verilmedi** ❌\nReddeden yetkili: <@${interaction.user.id}>`
    );

    await interaction.message.reply({
      content: `<@${member.id}>\nYanlış SS gönderdin. Lütfen şunlara dikkat et:\n📌 Abone olunacak son videoya **like + yorum** atılmalı.\n📅 **Tarih** gözükecek şekilde SS atılmalı.`
    });
  }
});

// ---- Abone SS Algılama ----
client.on(Events.MessageCreate, async message => {
  if (message.author.bot || message.channel.id !== ABONE_KANAL_ID) return;

  const yetkiliText =
    mesaideYetkililer.size > 0
      ? "Mesaideki yetkililerimiz: " +
        Array.from(mesaideYetkililer)
          .map(id => `<@${id}>`)
          .join(", ")
      : "Mesaide yetkili yok ❌";

  const kabulBtn = new ButtonBuilder()
    .setCustomId(`abone_kabul_${message.author.id}`)
    .setLabel("✅ Kabul Et")
    .setStyle(ButtonStyle.Success);

  const reddetBtn = new ButtonBuilder()
    .setCustomId(`abone_reddet_${message.author.id}`)
    .setLabel("❌ Reddet")
    .setStyle(ButtonStyle.Danger);

  const row = new ActionRowBuilder().addComponents(kabulBtn, reddetBtn);

  await message.reply({
    content: `📸 Yeni abone SS geldi: <@${message.author.id}>\n${yetkiliText}`,
    components: [row]
  });

  const aboneLog = message.guild.channels.cache.get(ABONE_LOG_KANAL);
  aboneLog?.send({
    content: `📥 Yeni abone SS geldi: <@${message.author.id}>`,
    files: message.attachments.map(a => a.url)
  });
});

client.login(TOKEN);



