import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0002_seed"),
    ]

    operations = [
        migrations.CreateModel(
            name="SupplierReturn",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("number", models.CharField(blank=True, max_length=30)),
                ("warehouse_id", models.CharField(max_length=10)),
                ("reason", models.CharField(max_length=20)),
                ("observations", models.TextField(null=True)),
                ("lines", models.JSONField(default=list)),
                ("status", models.CharField(max_length=20)),
                ("resolution", models.TextField(null=True)),
                ("inventory_movement_ids", models.JSONField(default=list)),
                ("created_by", models.BigIntegerField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "order",
                    models.ForeignKey(
                        db_column="purchase_order_id",
                        on_delete=django.db.models.deletion.PROTECT,
                        related_name="returns",
                        to="api.purchaseorder",
                    ),
                ),
                (
                    "supplier",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.PROTECT, to="api.supplier"
                    ),
                ),
            ],
            options={
                "db_table": "supplier_returns",
                "ordering": ["id"],
            },
        ),
        migrations.CreateModel(
            name="Evidence",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("url", models.CharField(max_length=500)),
                ("observation", models.TextField(null=True)),
                ("uploaded_by", models.BigIntegerField()),
                ("uploaded_at", models.DateTimeField(auto_now_add=True)),
                (
                    "supplier_return",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="evidences",
                        to="api.supplierreturn",
                    ),
                ),
            ],
            options={
                "db_table": "supplier_return_evidences",
                "ordering": ["id"],
            },
        ),
    ]
