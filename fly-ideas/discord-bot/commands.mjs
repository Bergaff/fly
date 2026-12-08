import { SlashCommandBuilder, PermissionFlagsBits } from 'discord.js';
export const commands = [
 new SlashCommandBuilder().setName('fly').setDescription('Цифровая муха: игра и модель')
 .addSubcommand(s => s.setName('status').setDescription('Состояние мухи'))
 .addSubcommand(s => s.setName('feed').setDescription('Покормить муху'))
 .addSubcommand(s => s.setName('play').setDescription('Запустить мини-арену')
   .addStringOption(o => o.setName('scenario').setDescription('Сценарий').addChoices({name:'Пища',value:'food'},{name:'Препятствие',value:'obstacle'})))
 .addSubcommand(s => s.setName('trace').setDescription('Последний результат модели'))
 .addSubcommand(s => s.setName('help').setDescription('Что умеет муха')),
 new SlashCommandBuilder().setName('fly-reactions').setDescription('Включить или выключить реакции в этом канале')
 .setDMPermission(false).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addStringOption(o => o.setName('mode').setDescription('Режим').setRequired(true).addChoices({name:'Включить',value:'on'},{name:'Выключить',value:'off'},{name:'Проверить',value:'status'}))
].map(c => c.toJSON());
