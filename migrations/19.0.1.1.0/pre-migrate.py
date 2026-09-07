"""Pre-migration: reproject geo columns from SRID 3857 to 2056 (Swiss LV95).

Must run BEFORE model loading because base_geoengine raises TypeError
when the column SRID doesn't match the field definition.
"""
import logging

_logger = logging.getLogger(__name__)

# (table, column, PostGIS geometry type)
_COLUMNS = [
    ("camping", "x_the_point", "POINT"),
    ("camping", "x_default_geom", "MULTIPOLYGON"),
    ("camping_place", "x_the_geom", "MULTIPOLYGON"),
    ("camping_parc", "x_the_geom", "MULTIPOLYGON"),
]

_TARGET_SRID = 2056


def migrate(cr, version):
    if not version:
        return

    for table, column, geotype in _COLUMNS:
        # Check if column exists and get its current SRID
        cr.execute(
            """
            SELECT srid
              FROM geometry_columns
             WHERE f_table_name = %s
               AND f_geometry_column = %s
            """,
            (table, column),
        )
        row = cr.fetchone()
        if not row:
            _logger.info(
                "Column %s.%s not found in geometry_columns, skipping.",
                table, column,
            )
            continue

        current_srid = row[0]
        if current_srid == _TARGET_SRID:
            _logger.info(
                "Column %s.%s already in SRID %s, skipping.",
                table, column, _TARGET_SRID,
            )
            continue

        _logger.info(
            "Reprojecting %s.%s from SRID %s to %s …",
            table, column, current_srid, _TARGET_SRID,
        )
        cr.execute(
            f"""
            ALTER TABLE {table}
              ALTER COLUMN {column}
              TYPE geometry({geotype}, {_TARGET_SRID})
              USING ST_Transform({column}, {_TARGET_SRID})
            """
        )
        _logger.info("Done reprojecting %s.%s.", table, column)
