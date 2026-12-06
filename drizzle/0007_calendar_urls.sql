-- the calendar's addresses were one string, separated by white space: now a list
UPDATE `connection` SET `config` = json_remove(
	json_set(`config`, '$.urls', json((
		WITH RECURSIVE `split`(`n`, `part`, `rest`) AS (
			SELECT 0, NULL, trim(replace(replace(replace(coalesce(json_extract(`connection`.`config`, '$.url'), ''), char(9), ' '), char(10), ' '), char(13), ' ')) || ' '
			UNION ALL
			SELECT `n` + 1, substr(`rest`, 1, instr(`rest`, ' ') - 1), substr(`rest`, instr(`rest`, ' ') + 1) FROM `split` WHERE `rest` <> ''
		)
		SELECT json_group_array(`part`) FROM (SELECT `part` FROM `split` WHERE `part` <> '' ORDER BY `n`)
	))),
	'$.url'
) WHERE `integration` = 'calendar';
